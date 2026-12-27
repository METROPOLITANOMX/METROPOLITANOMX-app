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
function mxOptimizarFoto(origen, ancho, alto, maxCaracteres) {
  if (!(ancho > 0 && alto > 0)) throw new Error("La imagen no tiene dimensiones válidas.");
  var limite = maxCaracteres || 250 * 1024;
  var escala = Math.min(1, 1024 / Math.max(ancho, alto)), cv = document.createElement("canvas");
  function dibujar(factor) {
    cv.width = Math.max(1, Math.round(ancho * factor));
    cv.height = Math.max(1, Math.round(alto * factor));
    cv.getContext("2d").drawImage(origen, 0, 0, cv.width, cv.height);
  }
  dibujar(escala);
  var pixeles = cv.getContext("2d", {willReadFrequently:true}).getImageData(0, 0, cv.width, cv.height).data;
  var transparente = false;
  for (var i = 3; i < pixeles.length; i += 4) if (pixeles[i] < 255) { transparente = true; break; }
  if (transparente && Math.max(cv.width, cv.height) > 900) {
    escala = Math.min(escala, 900 / Math.max(ancho, alto)); dibujar(escala);
  }
  for (;;) {
    var resultado = cv.toDataURL("image/webp", 0.80);
    if (!/^data:image\/webp;base64,/i.test(resultado))
      resultado = cv.toDataURL(transparente ? "image/png" : "image/jpeg", 0.80);
    if (!/^data:image\/(?:webp|png|jpeg);base64,/i.test(resultado)) throw new Error("El navegador no pudo comprimir la imagen.");
    if (resultado.length < limite) return resultado;
    if (cv.width === 1 && cv.height === 1) throw new Error("No se pudo reducir la foto a menos de 250 KB.");
    escala *= Math.min(0.9, Math.sqrt((limite - 1) / resultado.length) * 0.95);
    dibujar(escala);
  }
}
function mxAcabadoFoto(canvas, realzar) {
  var ctx = canvas.getContext("2d", { willReadFrequently:true });
  var imagen = ctx.getImageData(0, 0, canvas.width, canvas.height), datos = imagen.data;
  var minX = canvas.width, minY = canvas.height, maxX = -1, maxY = -1;
  for (var y = 0; y < canvas.height; y++) for (var x = 0; x < canvas.width; x++) {
    var i = (y * canvas.width + x) * 4 + 3;
    if (datos[i] < 25) datos[i] = 0;
    else { minX = Math.min(minX,x); minY = Math.min(minY,y); maxX = Math.max(maxX,x); maxY = Math.max(maxY,y); }
  }
  if (maxX < 0) throw new Error("No queda imagen visible. Deshaz el último cambio.");
  ctx.putImageData(imagen, 0, 0);
  var w = maxX - minX + 21, h = maxY - minY + 21, escala = Math.min(1,900/Math.max(w,h));
  var salida = document.createElement("canvas");
  salida.width = Math.max(1,Math.round(w*escala)); salida.height = Math.max(1,Math.round(h*escala));
  var sc = salida.getContext("2d");
  if (realzar) sc.filter = "contrast(1.06) saturate(1.08)";
  sc.drawImage(canvas,(10-minX)*escala,(10-minY)*escala,canvas.width*escala,canvas.height*escala);
  var finales = sc.getImageData(0,0,salida.width,salida.height);
  for (var p = 3; p < finales.data.length; p += 4) if (finales.data[p] < 25) finales.data[p] = 0;
  sc.putImageData(finales,0,0);
  return mxOptimizarFoto(salida, salida.width, salida.height);
}
function mxCargarModeloFoto() {
  return import("https://cdn.jsdelivr.net/npm/@imgly/background-removal/+esm");
}
function mxFotoPaddock(foto) {
  return new Promise(function(resolve,reject) {
    var img = new Image();
    img.onerror = function(){ reject(new Error("No se pudo abrir la foto para publicar.")); };
    img.onload = function() {
      try {
        var reducida = mxFotoFirebase(img,img.naturalWidth,img.naturalHeight);
        resolve(reducida);
      } catch (err) { reject(err); }
    };
    img.src = foto;
  });
}
var mxGar = (function() {
  var _s = { cfg: {}, motos: [], idx: 0, cols: [], hist: [] };
  var _seleccionFoto = null, _fotoSeleccionada = 0, _edicionFoto = null, _tareaIA = null, _syncSetup = 0, _colaNube = Promise.resolve(), _estadoSetup = "";
  var _fotoCarrusel = null, _timerCarrusel = null, _timerBorradorSetup = null, _cuentagotasActivo = false, _timerPintura3D = null;
  var _wizardGaraje=null;
  var _categoriasCargadas=false, _categoriasCargando=null, _categoriaCola=Promise.resolve();
  var _eliminandoCategoria=false;
  var _historialDbPromise=null, _historialTelemetriaReady=Promise.resolve();
  function abrirHistorialDb() {
    if (_historialDbPromise) return _historialDbPromise;
    _historialDbPromise = new Promise(function(resolve,reject) {
      if (typeof window==="undefined" || !window.indexedDB) { reject(new Error("IndexedDB no está disponible en este navegador.")); return; }
      var solicitud=window.indexedDB.open("mxp-historial",1);
      solicitud.onupgradeneeded=function() {
        if(!solicitud.result.objectStoreNames.contains("telemetria"))
          solicitud.result.createObjectStore("telemetria",{keyPath:"key"});
      };
      solicitud.onsuccess=function(){resolve(solicitud.result);};
      solicitud.onerror=function(){reject(solicitud.error||new Error("No se pudo abrir el almacenamiento del historial."));};
    });
    _historialDbPromise.catch(function(){_historialDbPromise=null;});
    return _historialDbPromise;
  }
  function claveTelemetriaHistorial(meta, disc) {
    return [String(_s.cfg.uid||""),String(meta.moto&&meta.moto.disc||disc||"MX").toUpperCase(),
      String(meta.circId||_s.cfg.circId||""),String(meta.id||"")].map(encodeURIComponent).join("|");
  }
  function operarTelemetriaHistorial(metodo, clave, datos) {
    return abrirHistorialDb().then(function(db) {
      return new Promise(function(resolve,reject) {
        var tx=db.transaction("telemetria","readwrite"), store=tx.objectStore("telemetria"), resultado;
        var solicitud=metodo==="get"?store.get(clave):store.put({key:clave,datos:datos});
        solicitud.onsuccess=function(){resultado=solicitud.result;};
        solicitud.onerror=function(){reject(solicitud.error||new Error("No se pudo acceder a la telemetría del historial."));};
        tx.oncomplete=function(){resolve(resultado);};
        tx.onerror=function(){reject(tx.error||new Error("No se pudo guardar la telemetría del historial."));};
        tx.onabort=function(){reject(tx.error||new Error("Se canceló el guardado de telemetría."));};
      });
    });
  }
  function guardarHistorialLocal(historial, clave) {
    var copia=JSON.parse(JSON.stringify(historial||[]));
    if(!_s.cfg.demo)copia.forEach(function(dia){(dia.tandas||[]).forEach(function(tanda){delete tanda.telemetriaBLE;});});
    localStorage.setItem(clave||claveHistorial(),JSON.stringify(copia));
  }
  function hidratarTelemetriaHistorial(historial, disc) {
    var tareas=[];
    (historial||[]).forEach(function(dia){(dia.tandas||[]).forEach(function(tanda){
      if(!tanda || tanda.telemetriaBLE || !tanda.id)return;
      var clave=claveTelemetriaHistorial(tanda,disc);
      tareas.push(operarTelemetriaHistorial("get",clave).then(function(registro){
        if(registro && registro.datos)tanda.telemetriaBLE=registro.datos;
      }));
    });});
    return Promise.all(tareas);
  }
  function guardarTelemetriasHistorial(historial, disc) {
    var tareas=[];
    (historial||[]).forEach(function(dia){(dia.tandas||[]).forEach(function(tanda){
      if(tanda && tanda.id && tanda.telemetriaBLE)
        tareas.push(operarTelemetriaHistorial("put",claveTelemetriaHistorial(tanda,disc),tanda.telemetriaBLE));
    });});
    return Promise.all(tareas);
  }
  function migrarTelemetriaHistorial() {
    var prefijo="mxp_hist_"+_s.cfg.uid, pendientes=[];
    if(typeof localStorage.length!=="number" || typeof localStorage.key!=="function")return Promise.resolve();
    for(var i=0;i<localStorage.length;i++) {
      var clave=localStorage.key(i);
      if(clave!==prefijo && clave.indexOf(prefijo+"_")!==0)continue;
      var texto=localStorage.getItem(clave);
      if(!texto)continue;
      var historial;
      try { historial=JSON.parse(texto); }
      catch(err) { console.error("No se pudo migrar un historial local inválido:",err);continue; }
      if(!Array.isArray(historial))continue;
      var discClave=clave===prefijo?"MX":clave.slice(prefijo.length+1);
      var registros=guardarTelemetriasHistorial(historial,discClave);
      if(historial.some(function(dia){return (dia.tandas||[]).some(function(tanda){return tanda&&tanda.telemetriaBLE;});}))
        pendientes.push((function(historialLocal,claveLocal,guardar){
        return guardar.then(function(){
          if(claveLocal===prefijo && localStorage.getItem(prefijo+"_categorias_v1")==="1") {
            if(typeof localStorage.removeItem==="function")localStorage.removeItem(claveLocal);
            return;
          }
          var actual=JSON.parse(localStorage.getItem(claveLocal)||"[]");
          guardarHistorialLocal(Array.isArray(actual)?actual:historialLocal,claveLocal);
        });
      })(historial,clave,registros));
    }
    return Promise.all(pendientes).then(function(){
      if(localStorage.getItem(prefijo+"_categorias_v1")==="1" &&
        typeof localStorage.removeItem==="function")localStorage.removeItem(prefijo);
      return hidratarTelemetriaHistorial(_s.hist,(_s.motos[_s.idx]||{}).disc);
    }).then(function(){
      if(typeof mxGar!=="undefined" && mxGar.pintarTiempos)mxGar.pintarTiempos();
    });
  }
  var modelosCategoria={MX:"Losi Promoto-MX",SM:"Losi Promoto-SM",PISTA_1_5:"RG Evolution",RALLY:"Rally RC",
    TT_1_8:"Mugen MBX8/MBX8R",TT_1_10:"Team Associated B6/B7 (2WD)",TOURING_1_10:"Xray T4/T5/T6",
    CRAWLER_1_10:"Axial SCX10 III",GT_1_8:"Mugen MRX",DRIFT_1_10:"Yokomo RD2.0"};
  var terrenoCategoria={MX:"Tierra Media / Compacta",SM:"Asfalto Liso",PISTA_1_5:"Asfalto",RALLY:"Tierra",
    TT_1_8:"Tierra compacta",TT_1_10:"Tierra compacta",TOURING_1_10:"Moqueta",CRAWLER_1_10:"Roca",
    GT_1_8:"Asfalto",DRIFT_1_10:"Asfalto"};

  function indicesVehiculosCategoria(disc) {
    var categoria=mxCategoriaDisc(disc||(_s.motos[_s.idx]||{}).disc||"MX"), indices=[];
    _s.motos.forEach(function(moto,indice){
      if(mxCategoriaDisc(moto.disc)===categoria)indices.push(indice);
    });
    return indices;
  }

  function claveHistorial(disc) {
    return "mxp_hist_"+_s.cfg.uid+(_s.cfg.demo?"":"_"+String(disc || (_s.motos[_s.idx]||{}).disc || "MX").toUpperCase());
  }
  function separarHistorialCategorias(antiguo) {
    if(!Array.isArray(antiguo))throw new Error("El historial anterior no es válido y no se ha modificado.");
    var separados={};
    antiguo.forEach(function(dia){
      if(!dia || !Array.isArray(dia.vtas)){
        console.warn("El historial anterior contiene un día sin vueltas reconocibles; se conserva sin clasificar.",dia);
        (separados.SIN_CLASIFICAR || (separados.SIN_CLASIFICAR=[])).push({
          fecha:dia && dia.fecha || "",vtas:[],tandas:[],datosLegacyOriginal:dia
        });
        return;
      }
      var tandas=Array.isArray(dia.tandas)?dia.tandas.filter(Boolean).slice().sort(function(a,b){return Number(a.desde)-Number(b.desde);}):[], cursor=0;
      function agregar(disc,desde,hasta,tanda) {
        if(hasta<=desde && !tanda)return;
        var destino=separados[disc] || (separados[disc]=[]), d=destino.find(function(x){return x.fecha===dia.fecha;});
        if(!d){d=Object.assign({},dia,{vtas:[],tandas:[]});destino.push(d);}
        var inicio=d.vtas.length;
        d.vtas=d.vtas.concat(dia.vtas.slice(desde,hasta));
        if(tanda)d.tandas.push(Object.assign({},tanda,{desde:inicio,hasta:d.vtas.length}));
      }
      tandas.forEach(function(t){
        var desde=Number(t && t.desde),hasta=Number(t && t.hasta);
        if(!Number.isInteger(desde) || !Number.isInteger(hasta) || desde<cursor || hasta<desde || hasta>dia.vtas.length)return;
        if(desde>cursor)agregar("SIN_CLASIFICAR",cursor,desde,null);
        var disc=String(t.moto && t.moto.disc || "").toUpperCase();
        agregar(Object.prototype.hasOwnProperty.call(modelosCategoria,disc)?disc:"SIN_CLASIFICAR",desde,hasta,t);
        cursor=hasta;
      });
      if(cursor<dia.vtas.length)agregar("SIN_CLASIFICAR",cursor,dia.vtas.length,null);
    });
    return separados;
  }
  function migrarHistorialCategorias() {
    if(_s.cfg.demo)return;
    var prefijo="mxp_hist_"+_s.cfg.uid, marca=prefijo+"_categorias_v1";
    if(localStorage.getItem(marca))return;
    var texto=localStorage.getItem(prefijo), separados=separarHistorialCategorias(texto?JSON.parse(texto):[]);
    Object.keys(separados).forEach(function(disc){
      var clave=prefijo+"_"+disc;
      if(localStorage.getItem(clave)===null)guardarHistorialLocal(separados[disc],clave);
    });
    localStorage.setItem(marca,"1");
  }
  function cargarHistorialActual() {
    var texto=localStorage.getItem(claveHistorial()), hist=texto?JSON.parse(texto):[];
    if(!Array.isArray(hist))throw new Error("El historial de la categoría no es válido; no se ha sobrescrito.");
    _s.hist=hist;
    if(!_s.cfg.demo) {
      var historialActivo=hist, claveActiva=claveHistorial(), disc=(_s.motos[_s.idx]||{}).disc;
      hidratarTelemetriaHistorial(hist,disc).then(function(){
        if(_s.hist===historialActivo && claveHistorial()===claveActiva && mxGar.pintarTiempos)mxGar.pintarTiempos();
      }).catch(function(err){
        console.error("No se pudo recuperar la telemetría BLE del historial:",err);
        estadoCategorias("No se pudo recuperar la telemetría BLE guardada: "+err.message);
      });
    }
  }
  function datosCategoria(m) {
    var datos={modelo:String(m.modelo||"").slice(0,60),dorsal:String(m.dorsal||"1").slice(0,20),
      disc:m.disc||"MX",colores:Array.isArray(m.colores)?m.colores:[],setup:mxFichaPublica(m.setup,m.disc)};
    if(m.bleAlias)datos.bleAlias=String(m.bleAlias).slice(0,60);
    return datos;
  }
  function estadoCategorias(texto) {
    var el=document.getElementById("estadoCategoriasP");if(!el)return;
    el.textContent=_s.cfg.demo?"":texto;
  }
  function guardarCategoriaNube(m) {
    if(_s.cfg.demo || !_categoriasCargadas || !m || !m.mxVehiculoId || !Object.prototype.hasOwnProperty.call(modelosCategoria,m.disc))return Promise.resolve();
    var datos=datosCategoria(m), firma=JSON.stringify(datos), anterior=Number(m.mxSyncCategoriaTs)||0;
    if(firma===m.mxSyncCategoriaFirma)return Promise.resolve();
    var ruta=FB_ROOT+"/pilotos/"+encodeURIComponent(_s.cfg.uid)+"/categorias/"+encodeURIComponent(mxCategoriaId(m.disc))+"/vehiculos/"+m.mxVehiculoId+".json";
    var ts=Math.max(Date.now(),anterior+1), conflicto=false;
    return mxTransaccionFirebase(ruta,function(actual){
      if(actual && Number(actual.actualizadoTs)>anterior){conflicto=true;return;}
      return Object.assign({},datos,{actualizadoTs:ts});
    }).then(function(){
      if(conflicto)throw new Error("La ficha cambió en otro dispositivo; no se ha sobrescrito.");
      m.mxSyncCategoriaTs=ts;m.mxSyncCategoriaFirma=firma;
      if(!saveMotos())throw new Error("La ficha se sincronizó, pero no se pudo guardar el estado local.");
    });
  }
  function encolarCategoriaNube(m) {
    _categoriaCola=_categoriaCola.then(function(){return guardarCategoriaNube(m);}).catch(function(err){
      console.error("No se pudo sincronizar la categoría:",err);
      estadoCategorias("Categoría sin sincronizar: "+err.message);
    });
    return _categoriaCola;
  }
  function jsonCategoriaEstable(valor) {
    if(Array.isArray(valor))return "["+valor.map(jsonCategoriaEstable).join(",")+"]";
    if(valor&&typeof valor==="object")return "{"+Object.keys(valor).sort().map(function(clave){
      return JSON.stringify(clave)+":"+jsonCategoriaEstable(valor[clave]);
    }).join(",")+"}";
    return JSON.stringify(valor);
  }
  function firmaVueltaTanda(valor) {
    var vuelta=valor&&typeof valor==="object"?valor:{ms:valor};
    var normalizada=Object.assign({},vuelta,{
      ms:Number(vuelta.ms),
      incidente:vuelta.incidente||"",
      manual:!!vuelta.manual,
      fueraTiempo:!!vuelta.fueraTiempo,
      invalidada:!!vuelta.invalidada
    });
    return jsonCategoriaEstable(normalizada);
  }
  function vueltasTandaIguales(a,b) {
    return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every(function(vuelta,indice){
      return firmaVueltaTanda(vuelta)===firmaVueltaTanda(b[indice]);
    });
  }
  function sincronizarTandaNube(meta,valores,disc) {
    if(_s.cfg.demo || !_categoriasCargadas || !meta || !meta.id || !Array.isArray(valores))return;
    disc=String(disc || meta.moto && meta.moto.disc || (_s.motos[_s.idx]||{}).disc || "").toUpperCase();
    if(!Object.prototype.hasOwnProperty.call(modelosCategoria,disc))return;
    var moto=meta.moto||{}, limpio={
      id:String(meta.id),circId:String(meta.circId||_s.cfg.circId),circuito:String(meta.circuito||_s.cfg.circNom),
      inicio:Number(meta.inicio)||0,fin:Number(meta.fin)||0,metros:Number(meta.metros)||null,
      moto:{modelo:String(moto.modelo||"").slice(0,60),dorsal:String(moto.dorsal||"1").slice(0,20),disc:disc},
      setup_snapshot:meta.setup_snapshot||null
    };
    var tiempos=JSON.parse(JSON.stringify(valores));
    var clave=encodeURIComponent(limpio.circId+"|"+limpio.id).replace(/\./g,"%2E");
    var ruta=FB_ROOT+"/pilotos/"+encodeURIComponent(_s.cfg.uid)+"/categorias/"+encodeURIComponent(mxCategoriaId(disc))+"/tandas/"+clave+".json";
    var conflicto=false;
    _categoriaCola=_categoriaCola.then(function(){
      return mxTransaccionFirebase(ruta,function(actual){
        if(actual && Array.isArray(actual.vueltas)){
          if(actual.vueltas.length>tiempos.length){
            if(vueltasTandaIguales(actual.vueltas.slice(0,tiempos.length),tiempos))return;
            conflicto=true;return;
          }
          if(!vueltasTandaIguales(actual.vueltas,tiempos.slice(0,actual.vueltas.length))){conflicto=true;return;}
          if(actual.vueltas.length===tiempos.length &&
            (Number(actual.meta&&actual.meta.fin)>Number(limpio.fin)||jsonCategoriaEstable(actual.meta)===jsonCategoriaEstable(limpio)))return;
        }
        return {meta:limpio,vueltas:tiempos,actualizadoTs:Date.now()};
      });
    }).then(function(){
      if(conflicto)throw new Error("La tanda tiene vueltas diferentes guardadas en otro dispositivo; se conservó la copia local y no se sobrescribió la versión en la nube.");
    }).catch(function(err){console.error("No se pudo sincronizar la tanda:",err);estadoCategorias("Tanda sin sincronizar: "+err.message);});
  }
  function aplicarResetTandasNube(marca) {
    var ts=Number(marca), uid=String(_s.cfg.uid||"");
    if(_s.cfg.demo || !Number.isFinite(ts) || ts<=0)return;
    var marcaLocal="mxp_tandas_reset_"+uid, anterior=Number(localStorage.getItem(marcaLocal))||0;
    if(ts<=anterior)return;
    var prefijo="mxp_hist_"+uid, claves=[];
    if(typeof localStorage.length==="number" && typeof localStorage.key==="function"){
      for(var i=0;i<localStorage.length;i++){
        var clave=localStorage.key(i);
        if(clave===prefijo || clave.indexOf(prefijo+"_")===0)claves.push(clave);
      }
    } else {
      claves.push(prefijo);
      Object.keys(modelosCategoria).map(mxCategoriaDisc).forEach(function(disc){claves.push(prefijo+"_"+String(disc).toUpperCase());});
      claves.push(prefijo+"_SIN_CLASIFICAR");
    }
    claves.forEach(function(clave){localStorage.removeItem(clave);});
    localStorage.setItem(marcaLocal,String(ts));
    _s.hist=[];
  }
  function cargarCategoriasNube() {
    if(_s.cfg.demo)return Promise.resolve();
    if(_categoriasCargando)return _categoriasCargando;
    estadoCategorias("Cargando categorías de la cuenta…");
    _categoriasCargando=fbJson(FB_ROOT+"/tandasResetTs.json?t="+Date.now(),{cache:"no-store"}).then(function(marca){
      aplicarResetTandasNube(marca);
      return fbJson(FB_ROOT+"/pilotos/"+encodeURIComponent(_s.cfg.uid)+"/categorias.json?t="+Date.now(),{cache:"no-store"});
    }).then(function(categorias){
      var moto=_s.motos[_s.idx]||{}, categoriaId=mxCategoriaId(moto.disc||"MX"), disc=mxCategoriaDisc(categoriaId);
      var nodo=categorias&&(categorias[categoriaId]||categorias[disc]);
      if(["MX","SM"].indexOf(disc)<0 || nodo&&nodo.vehiculos&&Object.keys(nodo.vehiculos).length)return categorias;
      return fbJson(FB_ROOT+"/circuitos/"+encodeURIComponent(_s.cfg.circId)+"/garaje/"+encodeURIComponent(_s.cfg.uid)+".json?t="+Date.now(),{cache:"no-store"}).then(function(legacy){
        if(!legacy || mxCategoriaDisc(legacy.disc||"MX")!==disc || (!legacy.setup&&!legacy.setupTxt))return categorias;
        var localSetup=migrarReglajesLosi(moto).setup;
        var remotoSetup=migrarReglajesLosi({disc:disc,setup:legacy.setup||{resumenAnterior:String(legacy.setupTxt).slice(0,600)}}).setup;
        var fichaLocal=localSetup.ficha||{}, fichaRemota=remotoSetup.ficha||{}, cambio=false;
        mxFichaGrupos(disc).forEach(function(grupo){grupo.campos.forEach(function(campo){
          var actual=fichaLocal[campo.key], remoto=fichaRemota[campo.key];
          if((actual==null||actual===""||actual==="Sin especificar") && remoto!=null&&remoto!==""&&remoto!=="Sin especificar"){
            fichaLocal[campo.key]=remoto;cambio=true;
          }
        });});
        if(!localSetup.resumenAnterior&&remotoSetup.resumenAnterior){localSetup.resumenAnterior=remotoSetup.resumenAnterior;cambio=true;}
        if((!moto.modelo||moto.modelo===modelosCategoria[disc])&&legacy.modelo&&moto.modelo!==legacy.modelo){moto.modelo=legacy.modelo;cambio=true;}
        if((!moto.dorsal||moto.dorsal==="1")&&legacy.dorsal&&moto.dorsal!==legacy.dorsal){moto.dorsal=legacy.dorsal;cambio=true;}
        moto.setup=localSetup;
        if(cambio&&!saveMotos())throw new Error("No se pudo guardar localmente el setup antiguo recuperado.");
        if(cambio)estadoCategorias("Setup antiguo de "+disc+" recuperado sin sobrescribir los valores locales.");
        return categorias;
      }).catch(function(err){
        console.error("No se pudo recuperar el setup raíz antiguo:",err);
        estadoCategorias("No se pudo recuperar el setup antiguo; se conservaron los datos locales: "+err.message);
        return categorias;
      });
    }).then(function(categorias){
      var cambios=false, conflictos=0;
      Object.keys(categorias||{}).sort(function(a,b){
        return (a===mxCategoriaId(a)?1:0)-(b===mxCategoriaId(b)?1:0);
      }).forEach(function(categoriaId){
        var disc=mxCategoriaDisc(categoriaId);
        if(!Object.prototype.hasOwnProperty.call(modelosCategoria,disc))return;
        var vehiculos=categorias[categoriaId] && categorias[categoriaId].vehiculos || {};
        Object.keys(vehiculos).forEach(function(id){
          var remoto=vehiculos[id];
          if(!remoto || mxCategoriaDisc(remoto.disc||categoriaId)!==disc || typeof remoto.modelo!=="string" || !remoto.setup)return;
          var local=_s.motos.find(function(m){return m.mxVehiculoId===id;});
          var datos={modelo:remoto.modelo,dorsal:remoto.dorsal||"1",disc:disc,colores:remoto.colores||[],setup:remoto.setup};
          if(remoto.bleAlias)datos.bleAlias=String(remoto.bleAlias).slice(0,60);
          var firma=JSON.stringify(datos);
          if(!local){
            local=migrarReglajesLosi(Object.assign({},datos,{mxVehiculoId:id,fotos:["","","",""],vtas:0}));
            local.mxSyncCategoriaTs=Number(remoto.actualizadoTs)||0;local.mxSyncCategoriaFirma=JSON.stringify(datosCategoria(local));
            _s.motos.push(local);cambios=true;
          } else if(Number(remoto.actualizadoTs)>Number(local.mxSyncCategoriaTs||0)){
            var editando=local===_s.motos[_s.idx] && document.getElementById("sec_garaje") && document.getElementById("sec_garaje").style.display!=="none";
            if(!editando && local.mxSyncCategoriaFirma && JSON.stringify(datosCategoria(local))===local.mxSyncCategoriaFirma){
              Object.assign(local,datos);if(!datos.bleAlias)delete local.bleAlias;migrarReglajesLosi(local);
              local.mxSyncCategoriaTs=Number(remoto.actualizadoTs)||0;local.mxSyncCategoriaFirma=JSON.stringify(datosCategoria(local));cambios=true;
            } else if(JSON.stringify(datosCategoria(local))===firma){
              local.mxSyncCategoriaTs=Number(remoto.actualizadoTs)||0;local.mxSyncCategoriaFirma=firma;cambios=true;
            } else conflictos++;
          }
        });
      });
      if(cambios && !saveMotos())throw new Error("No se pudieron guardar localmente las categorías recuperadas.");
      _categoriasCargadas=true;
      var activa=String((_s.motos[_s.idx]||{}).disc||"MX"), categoriaActiva=mxCategoriaId(activa);
      var raizActiva=categorias && (categorias[categoriaActiva] || categorias[activa]) || {}, tandas=raizActiva.tandas || {};
      Object.keys(tandas).forEach(function(id){
        var registro=tandas[id], meta=registro && registro.meta;
        if(!meta || !meta.id || !Array.isArray(registro.vueltas) || !meta.moto || meta.moto.disc!==activa)return;
        var diaLocal=null, tandaLocal=null;
        _s.hist.some(function(d){
          var t=(d.tandas||[]).find(function(x){return x.id===meta.id && x.circId===meta.circId;});
          if(!t)return false;
          diaLocal=d;tandaLocal=t;return true;
        });
        if(!tandaLocal){
          if(typeof mxGar.sincronizarTandaLocal==="function")mxGar.sincronizarTandaLocal(meta,registro.vueltas,true);
          return;
        }
        var diaVueltas=diaLocal.vtas||[],desde=Number(tandaLocal.desde),hasta=Number(tandaLocal.hasta);
        if(!Number.isInteger(desde)||!Number.isInteger(hasta)||desde<0||hasta<desde||hasta>diaVueltas.length)return;
        var localVueltas=diaVueltas.slice(desde,hasta);
        var localParaNube=localVueltas.map(function(v,i){
          var marca=tandaLocal.incidentes&&tandaLocal.incidentes[i],opciones=tandaLocal.marcasVuelta&&tandaLocal.marcasVuelta[i];
          return marca||opciones?Object.assign({ms:Number(v&&typeof v==="object"?v.ms:v),incidente:marca||""},opciones||{}):v;
        });
        var remotoAmpliaLocal=registro.vueltas.length>localParaNube.length&&
          JSON.stringify(registro.vueltas.slice(0,localParaNube.length))===JSON.stringify(localParaNube);
        if(remotoAmpliaLocal&&String(meta.circId)===String(_s.cfg.circId)&&typeof mxGar.sincronizarTandaLocal==="function")
          mxGar.sincronizarTandaLocal(meta,registro.vueltas,true);
      });
      var garaje=document.getElementById("sec_garaje");
      if(cambios && (!garaje || garaje.style.display==="none"))mxGar.pintarGaraje();
      if(conflictos)estadoCategorias("Hay "+conflictos+" ficha(s) modificadas en otro dispositivo; no se han sobrescrito.");
      else estadoCategorias("Categorías recuperadas; las fotos permanecen en este dispositivo.");
      _s.motos.forEach(encolarCategoriaNube);
      if(typeof mxGar.sincronizarHistorialNube==="function")mxGar.sincronizarHistorialNube();
    }).catch(function(err){
      _categoriasCargadas=false;
      console.error("No se pudieron recuperar las categorías:",err);
      estadoCategorias("Categorías solo locales: "+err.message+". Vuelve a conectar para sincronizarlas.");
    }).finally(function(){_categoriasCargando=null;});
    return _categoriasCargando;
  }

  function loadLocal() {
    try { _s.motos = JSON.parse(localStorage.getItem("mxp_gar_" + _s.cfg.uid) || "[]"); } catch (e) { _s.motos = []; }
    if (!_s.motos.length) _s.motos = [{ modelo: "Losi Promoto-MX", dorsal: "1", disc: "MX", colores: [], fotos: ["", "", "", ""], vtas: 0, setup: {} }];
    var antes = JSON.stringify(_s.motos);
    _s.motos.forEach(function(m){if(!m.mxVehiculoId)m.mxVehiculoId="v_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,12);migrarReglajesLosi(m);});
    if (JSON.stringify(_s.motos) !== antes) saveMotos();
  }
  function saveMotos() {
    _s.motos.forEach(function(m){if(!m.mxVehiculoId)m.mxVehiculoId="v_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,12);});
    try { localStorage.setItem("mxp_gar_" + _s.cfg.uid, JSON.stringify(_s.motos)); return true; }
    catch (e) {
      console.error("No se pudo guardar el garaje en el almacenamiento del navegador:", e);
      alert(e && e.name === "QuotaExceededError" ?
        "No queda espacio en el almacenamiento de esta aplicación. Libera espacio del navegador y vuelve a intentarlo." :
        "No se pudo guardar el garaje en este navegador. Revisa sus permisos y vuelve a intentarlo.");
      return false;
    }
  }
  function colorHex3D(color) {
    if (color && typeof color === "object") {
      if ([color.r,color.g,color.b].every(function(n){return Number.isInteger(n) && n >= 0 && n <= 255;}))
        return "#" + [color.r,color.g,color.b].map(function(n){return ("0"+n.toString(16)).slice(-2);}).join("");
      color = color.hex || color.color;
    }
    if (typeof color !== "string") return "";
    var valor=color.trim(), rgb=valor.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
    if (/^#[0-9a-f]{3}$/i.test(valor)) valor="#" + valor.slice(1).split("").map(function(c){return c+c;}).join("");
    if (/^#[0-9a-f]{6}$/i.test(valor)) return valor.toLowerCase();
    if (rgb) return colorHex3D({r:Number(rgb[1]),g:Number(rgb[2]),b:Number(rgb[3])});
    return "";
  }
  function colorMoto3D(moto) {
    moto=moto||{};
    return colorHex3D(moto.color3d)||colorHex3D(moto.color)||colorHex3D(moto.colorPrincipal)||colorHex3D(Array.isArray(moto.colores)&&moto.colores[0])||"#ffffff";
  }
  var componentesMantenimiento = {
    cadena:{nombre:"Cadena y piñón / corona",limite:150},
    flywheel:{nombre:"Volante MS6X / rodamientos Flywheel",limite:300},
    freno:{nombre:"Cable y pinza de freno delantero",limite:200},
    aceites:{nombre:"Aceites de horquilla y amortiguador",limite:250}
  };
  if(typeof modoPistaDemo!=="undefined" && modoPistaDemo) componentesMantenimiento = {
    transmision:{nombre:"Transmisión",limite:150},
    direccion:{nombre:"Dirección y rodamientos",limite:300},
    freno:{nombre:"Freno delantero",limite:200},
    suspensiones:{nombre:"Suspensiones",limite:250}
  };
  function mantenimientoMoto(m) {
    if (!m.mantenimiento) m.mantenimiento={total:Number(m.vtas)||0,componentes:{},sesiones:{}};
    var datos=m.mantenimiento;
    if (!datos.componentes) datos.componentes={};
    if (!datos.sesiones) datos.sesiones={};
    return datos;
  }
  function actualizarResumenMantenimiento(m) {
    var datos=mantenimientoMoto(m), total=Number(datos.total)||0, caidas=Number(datos.caidas)||0;
    var desdeRevision=Math.min.apply(null,Object.keys(componentesMantenimiento).map(function(id){return Number((datos.componentes[id]||{}).desde)||0;}));
    var resumen=document.getElementById("resumenDesgasteGar"), uso=document.getElementById("usoMantenimientoGar"), aviso=document.getElementById("avisoMantenimientoGar");
    if(resumen)resumen.textContent=" · "+total+" vueltas · "+caidas+" caídas registradas"+(total-desdeRevision>=200?" · ⚠️ revisar":"");
    if(uso)uso.textContent="Uso registrado: "+total+" vueltas · "+caidas+" caídas registradas desde la activación del contador. No sustituye una inspección real.";
    if(aviso)aviso.textContent=total-desdeRevision>=200?"⚠️ Taller: revisa la moto; han pasado "+(total-desdeRevision)+" vueltas desde la última revisión completa.":"";
  }
  function pintarMantenimiento(m) {
    var destino=document.getElementById("infoDesgasteGar");
    if (!destino) return;
    var disc=String(m.disc||"MX").toUpperCase();
    var meta=mxCategoriaMeta(disc);
    if(meta&&meta.tipo==="coche")componentesMantenimiento={
      transmision:{nombre:"Transmisión y rodamientos",limite:150},
      direccion:{nombre:"Dirección y rodamientos",limite:300},
      freno:{nombre:"Frenos",limite:200},
      suspensiones:{nombre:"Suspensiones",limite:250}
    };
    else componentesMantenimiento={
      cadena:{nombre:"Cadena y piñón / corona",limite:150},
      flywheel:{nombre:"Volante MS6X / rodamientos Flywheel",limite:300},
      freno:{nombre:"Cable y pinza de freno delantero",limite:200},
      aceites:{nombre:"Aceites de horquilla y amortiguador",limite:250}
    };
    var datos=mantenimientoMoto(m), total=Number(datos.total)||0;
    destino.innerHTML='<b>🛠️ MANTENIMIENTO ORIENTATIVO</b><div id="usoMantenimientoGar"></div><div id="avisoMantenimientoGar" style="color:#ffc107"></div>'+
      Object.keys(componentesMantenimiento).map(function(id){
        var c=componentesMantenimiento[id], revision=datos.componentes[id]||{}, vueltas=Math.max(0,total-(Number(revision.desde)||0));
        var vida=Math.max(0,100-Math.round(vueltas/c.limite*100)), color=vida>40?"#20c997":_s.cfg.galeriaUnificada?"#ffb020":"#ff4d5e";
        var fecha=revision.fecha?new Date(revision.fecha).toLocaleDateString("es-ES"):"Sin revisión registrada";
        return '<div style="margin-top:10px"><b>'+esc(c.nombre)+'</b> · '+vueltas+'/'+c.limite+' vueltas · '+vida+' %'+
          '<div style="height:7px;background:#333;border-radius:4px"><div style="height:100%;width:'+vida+'%;background:'+color+'"></div></div>'+
          '<div>Último cambio: '+esc(fecha)+(revision.nota?' · '+esc(revision.nota):'')+'</div>'+
          '<input id="notaMantenimiento_'+id+'" maxlength="120" placeholder="Nota opcional de revisión">'+
          '<button type="button" onclick="mxGar.revisarMantenimiento(\''+id+'\')" style="font-size:10px">✅ Cambiado / Revisado</button></div>';
      }).join("")+'<button type="button" onclick="mxGar.revisarMantenimiento(\'todos\')" style="margin-top:10px">🛠️ Revisión General Completa</button>';
    actualizarResumenMantenimiento(m);
  }
  function saveHist() {
    guardarHistorialLocal(_s.hist,claveHistorial());
  }

  function injectUI() {
    var sg = document.getElementById(_s.cfg.garId || "slotGaraje");
    var opcionesCategoriasWizard=CATEGORIAS_RC.map(function(categoria){
      return '<option value="'+esc(categoria.disc)+'">'+esc(categoria.nombre)+'</option>';
    }).join("");
    if (sg) {
      sg.innerHTML =
        '<div class="card" style="border-color:#20c997">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' +
            '<b style="color:#ffc107;font-size:13px">'+(_s.cfg.galeriaUnificada?'🏁 MOTO ACTIVA':'🚗 MI VEHÍCULO ACTIVO EN PISTA')+'</b>' +
            (_s.cfg.galeriaUnificada ? '<button class="garaje-nueva-moto" onclick="vibrar();mxGar.nuevaMoto()">+ NUEVA MOTO</button>' :
              '<button onclick="vibrar();mxGar.nuevaMoto()" style="background:linear-gradient(180deg,#4be5b6,#12b886);color:#000;padding:6px 9px;font-size:10px">+ NUEVO VEHÍCULO</button>') +
          '</div>' +
          (_s.cfg.allowEditNom ? (_s.cfg.galeriaUnificada ? '<div class="garaje-nombre-piloto"><label style="font-size:10px;color:#0dcaf0">NOMBRE EN PARRILLA</label><input id="gNomPil" placeholder="Nombre Piloto"></div>' :
            '<div><label style="font-size:10px;color:#0dcaf0">NOMBRE EN PARRILLA</label><input id="gNomPil" placeholder="Nombre Piloto"></div>') : '') +
          (!_s.cfg.galeriaUnificada ? '<label for="categoriaGarajeDir">CATEGORÍA</label><select id="categoriaGarajeDir" onchange="mxGar.cambiarCategoria(this.value)"><option value="mx">🏍️ MX (Motocross)</option><option value="sm">🏁 SM (Supermoto)</option><option value="1_5pista">🔥 1/5 Pista</option><option value="rally">🚗 RC Rally</option><option value="1_8tt">🏜️ 1/8 TT</option><option value="1_10tt">⚡ 1/10 TT</option><option value="1_10touring">🏁 1/10 Touring</option><option value="1_10crawler">🧗 1/10 Crawler</option><option value="1_8gt">🏎️ 1/8 GT</option><option value="1_10drift">💨 1/10 Drift</option></select>' : '') +
          (_s.cfg.galeriaUnificada ? '<div class="garaje-acciones-principales" role="group" aria-label="Acciones principales del garaje">' +
            '<button type="button" class="garaje-accion-setup" onclick="mxGar.abrirSeccionGaraje(\'setup\')">🔧 SETUP DE CARRERA</button>' +
            '<button type="button" class="garaje-accion-mantenimiento" onclick="mxGar.abrirMantenimientoGaraje()">🛠️ MANTENIMIENTO Y BATERÍAS</button>' +
            '<button type="button" class="garaje-accion-foto" onclick="mxGar.abrirAsistenteFoto()">📸 ACTUALIZAR FOTO / COLORES</button>' +
          '</div><button type="button" class="garaje-gestionar" onclick="mxGar.abrirGestionGaraje()">⚙️ Gestionar Garaje</button>' : '') +
          '<select id="selMotoGar" onchange="mxGar.cambiarMoto(this.value)"></select>' +
          (_s.cfg.galeriaUnificada ? '<div id="garajeVisor3D" class="garaje-visor3d" aria-label="Vista del vehículo en el taller"></div>' : '') +
          (_s.cfg.galeriaUnificada ? '<div class="garaje-carrusel" role="region" aria-label="Vehículos guardados" onscroll="mxGar.desplazarCarrusel()"></div>' : '') +
          (_s.cfg.galeriaUnificada ? '<div class="setup-tools"><button type="button" onclick="mxGar.actualizarMotos()">🔄 ACTUALIZAR FORMATO DE VEHÍCULOS</button><div class="garaje-clonar"><label for="selClonarSetup">Clonar reglajes desde</label><select id="selClonarSetup"></select><button type="button" onclick="mxGar.clonarSetup()">CLONAR SETUP</button></div></div>' :
            '<div class="setup-tools"><button onclick="mxGar.actualizarMotos()">🔄 ACTUALIZAR TODOS MIS VEHÍCULOS AL FORMATO PRO</button><label for="selClonarSetup">Copiar reglajes desde</label><select id="selClonarSetup"></select><button onclick="mxGar.clonarSetup()">📋 CLONAR SETUP DE OTRO VEHÍCULO</button></div>') +
          '<div id="escenaGaraje"></div>' +
          '<div class="grid2"><div><label style="font-size:10px;color:#aaa">MODELO</label><input id="gMod" placeholder="Losi Promoto-MX"></div><div><label style="font-size:10px;color:#aaa">DORSAL</label><input id="gDor" placeholder="46"></div></div>' +
          '<button type="button" class="'+(_s.cfg.galeriaUnificada?'garaje-eliminar-moto':'')+'" onclick="mxGar.eliminarMoto()"'+(_s.cfg.galeriaUnificada?'':' style="width:100%;margin:5px 0;background:#9b1c31;color:#fff"')+'>🗑️ '+(_s.cfg.galeriaUnificada?'Eliminar Moto':'ELIMINAR')+'</button>' +
          '<div style="font-size:11px;color:#0dcaf0;font-weight:bold;margin:4px 0 6px">📸 FOTOS DE TU VEHÍCULO</div>' +
          '<div class="foto-acciones-compartidas" role="group" aria-label="Acciones de la foto seleccionada">' +
            '<button type="button" data-foto-accion="abrirCamFoto" onclick="mxGar.accionFotoSeleccionada(\'abrirCamFoto\')">📷 Hacer foto</button>' +
            '<button type="button" data-foto-accion="abrirGaleriaFoto" onclick="mxGar.accionFotoSeleccionada(\'abrirGaleriaFoto\')">🖼️ Galería</button>' +
            '<button type="button" data-foto-accion="quitarFondoIA" onclick="mxGar.accionFotoSeleccionada(\'quitarFondoIA\')">✂️ Fondo IA</button>' +
            '<button type="button" data-foto-accion="abrirEditorFoto" onclick="mxGar.accionFotoSeleccionada(\'abrirEditorFoto\')">🖌️ Pincel manual</button>' +
            '<button type="button" data-foto-accion="quitarCaballete" onclick="mxGar.accionFotoSeleccionada(\'quitarCaballete\')">🧽 Quitar Caballete</button>' +
            '<button type="button" data-foto-accion="restaurarFotoOriginal" onclick="mxGar.accionFotoSeleccionada(\'restaurarFotoOriginal\')">↩️ Original</button>' +
            '<button id="btnCuentagotasFoto" type="button" data-necesita-foto="true" onclick="mxGar.activarCuentagotas()">🧪 Cuentagotas foto</button>' +
            '<button id="btnDetectarColorFoto" type="button" data-necesita-foto="true" onclick="mxGar.detectarColoresFoto()">🎨 Detectar colores</button>' +
            '<button type="button" onclick="mxGar.abrirCapColor()">📸 Capturar colores</button>' +
            '<button type="button" data-foto-accion="borrarFoto" onclick="mxGar.accionFotoSeleccionada(\'borrarFoto\')">🗑️ Quitar foto</button></div>' +
          '<div id="gridFotosGar" class="foto-grid"></div><div id="estadoFotosGar" role="status" aria-live="polite"></div>' +
          '<input id="fotoCamaraNativa" type="file" accept="image/*" capture="environment" hidden onchange="mxGar.recibirFoto(this)">' +
          '<input id="fotoGaleria" type="file" accept="image/*" hidden onchange="mxGar.recibirFoto(this)">' +
          '<details class="garaje-acordeon garaje-paddock"' + (_s.cfg.galeriaUnificada ? '' : ' open') + '><summary>🌍 PADDOCK</summary>' +
          '<div class="box-sub" style="font-size:11px">La foto de tu vehículo es privada hasta que la publiques para podios. Al publicarla será visible para Dirección y quienes consulten los datos del circuito; una imagen ya descargada no se puede retirar.' +
            '<div class="grid2"><button id="btnFotoPodio" onclick="mxGar.publicarFotoPodio()" style="font-size:10px">AUTORIZAR FOTO PARA PODIOS</button><button id="btnRetirarFotoPodio" onclick="mxGar.retirarFotoPodio()" style="font-size:10px;background:#333;color:#fff">RETIRAR FOTO PUBLICADA</button></div><div id="estadoFotoPodio"></div></div>' +
          '<button onclick="vibrar();mxGar.compartirWa()" class="setup-share-button">📲 COMPARTIR FICHA EN WHATSAPP</button>' +
          '<button onclick="vibrar(25);mxGar.publicarPaddock()" style="width:100%;background:linear-gradient(180deg,#845ef7,#5f3dc4);color:#fff;font-size:11px">🌍 PUBLICAR EN PADDOCK MUNDIAL</button></details>' +
          '<div class="box-sub garaje-firma" style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
            '<div style="font-size:11px">Firma Antena: <b id="lblFirmaGar" style="color:#ff4d5e">PENDIENTE</b><div id="muestrasGar" style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px"></div></div>' +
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
              '<button onclick="vibrar();mxGar.limpiarCols()" style="background:'+(_s.cfg.galeriaUnificada?'#333':'#dc3545')+';color:#fff;padding:5px 8px;font-size:10px">Limpiar</button>' +
            '</div>' +
            '<label for="manualColGar" style="font-size:10px;color:#aaa">Color manual</label><input id="manualColGar" type="color" value="#ff0000"><button type="button" onclick="mxGar.addManualCol()">➕ Añadir color</button>' +
            '<button onclick="vibrar(25);mxGar.guardarFirma()" style="width:100%;background:linear-gradient(180deg,#4be5b6,#12b886);color:#000;font-size:11px">💾 GUARDAR FIRMA EN NUBE</button>' +
          '</div>' +
          '<details class="garaje-acordeon garaje-setup"' + (_s.cfg.galeriaUnificada ? '' : ' open') + '><summary>'+(_s.cfg.galeriaUnificada?'🔧 SETUP DE CARRERA':'🔧 SETUP')+'</summary>' +
          '<b style="color:#0dcaf0;font-size:11px">🔧 FICHA TÉCNICA DE REGLAJES</b>' +
          '<p class="setup-notice">Los reglajes son valores de referencia para el vehículo activo; comprueba el montaje real. La app no los mide ni programa. Al guardar, reglajes y notas son visibles en el circuito. Guarda antes de compartir o publicar.</p>' +
          '<div id="asistenteFichaGar">'+(_s.cfg.ingeniero ? mxIngeniero.formulario() : '')+'</div>' +
          '<div id="camposFichaGar">'+mxFichaFormulario()+'</div>' +
          '<details id="setupAnterior" class="setup-group"'+(typeof modoRally!=="undefined" && modoRally?' hidden':'')+'><summary>Reglajes anteriores conservados</summary><div class="grid2 setup-fields">' +
            '<input id="gTerr" placeholder="Terreno (Seco / Agarre)"><input id="gHorq" placeholder="Horquilla (ej. 50wt)">' +
            '<input id="gAmort" placeholder="Amortiguador (ej. 35wt)"><input id="gDes" placeholder="Piñon/Corona (12T/40T)">' +
            '<input id="gNeum" placeholder="Neumaticos (MX53)"><input id="gGyroLegacy" placeholder="MS6X (ej. 60% / Dirt)">' +
          '</div></details><div id="gEstadoSetup" role="status" aria-live="polite"></div>' +
          '<div class="garaje-guardar" style="display:flex;gap:6px;margin:14px auto 4px">' +
            '<button onclick="vibrar(25);mxGar.guardarMoto()" style="background:linear-gradient(180deg,#ffe066,#f59f00);color:#000">💾 GUARDAR SETUP</button>' +
          '</div></details>' +
          '<details class="garaje-acordeon garaje-mantenimiento"' + (_s.cfg.galeriaUnificada ? '' : ' open') + '><summary>'+(_s.cfg.galeriaUnificada?'🛠️ MANTENIMIENTO':'🛠️ MANT.')+' <span id="resumenDesgasteGar"></span></summary>' +
          '<div id="infoDesgasteGar" style="margin-top:8px;font-size:11px;color:#aaa;background:#101218;padding:7px;border-radius:7px"></div></details>' +
        '</div>';
      if (_s.cfg.galeriaUnificada) {
        var setup = sg.querySelector(".garaje-setup");
        var secGaraje = document.getElementById("sec_garaje");
        if (secGaraje && !secGaraje._mxAcordeonesUnicos) {
          secGaraje._mxAcordeonesUnicos = true;
          secGaraje.addEventListener("click", function(ev) {
            var resumen = ev.target.closest && ev.target.closest("#slotGaraje .garaje-acordeon>summary, #parqueBateriasP>summary");
            if (!resumen) return;
            var panel = resumen.parentElement;
            setTimeout(function() {
              if (!panel.open) return;
              secGaraje.querySelectorAll("#slotGaraje .garaje-acordeon[open], #parqueBateriasP[open]").forEach(function(otro) {
                if (otro !== panel) otro.open = false;
              });
            }, 0);
          });
        }
        var fotos = document.createElement("details");
        fotos.className = "garaje-acordeon garaje-fotos";
        fotos.innerHTML = "<summary>📸 FOTOS</summary>";
        fotos.addEventListener("toggle", function() {
          if (fotos.open) requestAnimationFrame(function(){ centrarFotoSeleccionada(false); });
        });
        var gridFotos = document.getElementById("gridFotosGar"), tituloFotos = gridFotos.previousElementSibling;
        [tituloFotos, gridFotos, document.getElementById("estadoFotosGar"), sg.querySelector(".foto-acciones-compartidas"),
          document.getElementById("fotoCamaraNativa"), document.getElementById("fotoGaleria"),
          sg.querySelector(".garaje-firma"), document.getElementById("boxCapGar")].forEach(function(nodo){ fotos.appendChild(nodo); });
        setup.parentNode.insertBefore(fotos, setup);
        var gestion = document.createElement("details");
        gestion.className = "garaje-acordeon garaje-gestion";
        gestion.innerHTML = "<summary>📋 CLONAR</summary>";
        gestion.appendChild(document.getElementById("gMod").closest(".grid2"));
        gestion.appendChild(sg.querySelector(".setup-tools"));
        setup.parentNode.insertBefore(gestion, setup);
        if(!sg._mxEventosSetup) {
          sg._mxEventosSetup=true;
          sg.addEventListener("input", function(ev) {
            actualizarFichaCarrusel(ev);
            if (ev.target.closest && ev.target.closest(".garaje-setup")) programarBorradorSetup();
          });
          sg.addEventListener("change", function(ev){
            actualizarFichaCarrusel(ev);
            if (ev.target.closest && ev.target.closest(".garaje-setup")) programarBorradorSetup();
            if(ev.target.id==="setup_propulsion")actualizarPropulsionGar();
            if(ev.target.id==="gDisc" && _s.cfg.ingeniero)mxIngeniero.previsualizar(true);
          });
          sg.addEventListener("click", function(ev) {
            var resumen = ev.target.closest && ev.target.closest(".garaje-setup .setup-group>summary");
            if (!resumen) return;
            var grupo = resumen.parentElement;
            setTimeout(function() {
              if (!grupo.open) return;
              sg.querySelectorAll(".garaje-setup .setup-group[open]").forEach(function(otro) {
                if (otro !== grupo) otro.open = false;
              });
            }, 0);
          });
          ["input","change"].forEach(function(tipo){ sg.addEventListener(tipo, function(ev){
            if (ev.target.closest && ev.target.closest(".garaje-setup") && _s.cfg.onSetupPreview) _s.cfg.onSetupPreview();
          }); });
        }
      }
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
          '<button id="compartirTandaActual" class="setup-share-button" style="display:none" onclick="mxGar.compartirTandaActual()">📲 COMPARTIR TANDA EN WHATSAPP</button>' +
          '<button id="copiarCronicaActual" class="setup-share-button" style="display:none" onclick="mxGar.copiarCronica()">📰 COPIAR CRÓNICA WHATSAPP</button>' +
          '<div id="informeIngenieroActual" class="ingeniero-informe" style="display:none"></div>' +
          '<section class="tiempos-section">' +
            '<h3>🏆 CAMPEONATO DEL DÍA</h3>' +
            '<div id="boxCampDia" class="tiempos-list"></div>' +
            '<button onclick="mxGar.podioManga()">📸 COMPARTIR CLASIFICACIÓN / PODIO DE MANGA</button><div id="podioMangaTiempos" role="status"></div>' +
          '</section>' +
          '<details class="tiempos-section"' + (_s.cfg.galeriaUnificada ? '' : ' open') + '>' +
            '<summary>📅 HISTORIAL DE VUELTAS</summary>' +
            '<div id="listaDiasHist" class="tiempos-list"></div>' +
            '<details id="historialSinClasificarP" hidden><summary>📁 Vueltas antiguas sin categoría verificable</summary><p>Se conservan aparte para no mezclarlas con récords de otras categorías.</p><div id="listaSinClasificarP"></div></details>' +
            '<button id="btnUnirTandasCoincidentes" class="setup-share-button" onclick="mxGar.unirTandasCoincidentes()">🏁 UNIR TANDAS COINCIDENTES</button>' +
            '<div id="resultadoTandasCoincidentes" role="status" aria-live="polite"></div>' +
          '</details>' +
          '<details id="evolucionDiaPanel" class="tiempos-section evolucion-dia"' + (_s.cfg.galeriaUnificada ? '' : ' open') + '>' +
            '<summary>📈 EVOLUCIÓN DEL DÍA Y TELEMETRÍA</summary>' +
            '<label for="evolucionFecha">Día seleccionado</label><select id="evolucionFecha" onchange="mxGar.pintarEvolucionDia()"></select>' +
            '<div class="evolucion-leyenda"><span>━━ Mejor vuelta</span><span>━━ Vuelta media</span><span>· Regularidad por tanda</span></div>' +
            '<canvas id="evolucionDiaCanvas" width="960" height="300" aria-label="Gráfico de mejor vuelta y media por hora del día"></canvas>' +
            '<div class="evolucion-comparadores"><label>Tanda A<select id="evolucionTandaA" onchange="mxGar.pintarEvolucionDia()"></select></label><label>Tanda B<select id="evolucionTandaB" onchange="mxGar.pintarEvolucionDia()"></select></label></div>' +
            '<div id="evolucionComparativa" class="tiempos-duelo"></div>' +
            '<div class="evolucion-telemetria"><div id="evolucionTop3" class="evolucion-indicador"></div><div id="evolucionFatiga" class="evolucion-indicador"></div></div>' +
            '<div id="evolucionDiagnostico" class="evolucion-diagnostico"></div>' +
          '</details>' +
          '<details class="tiempos-section"' + (_s.cfg.galeriaUnificada ? '' : ' open') + '>' +
            '<summary>⚔️ COMPARAR CON OTRO PILOTO</summary>' +
            '<select id="selRivalDuelo" aria-label="Elegir piloto para comparar" onchange="mxGar.pintarDuelo()"></select>' +
            '<div id="boxDuelo" class="tiempos-duelo"></div>' +
          '</details>' +
        '</div>';
    }
    if (!document.getElementById("modalRecorteFoto")) {
      var editor = document.createElement("div");
      editor.innerHTML = '<div id="modalRecorteFoto" class="cam-modal"><div class="cam-box foto-editor">' +
        '<b>🖌️ RETOQUE MANUAL</b><p>Usa el pincel para borrar o restaurar píxeles desde la foto original.</p>' +
        '<canvas id="canvasRecorteFoto" class="checker" onpointerdown="mxGar.iniciarTrazoFoto(event)" onpointermove="mxGar.moverTrazoFoto(event)" onpointerup="mxGar.terminarTrazoFoto(event)" onpointercancel="mxGar.terminarTrazoFoto(event)" aria-label="Foto: desliza para borrar"></canvas>' +
        '<div class="grid2"><button type="button" onclick="mxGar.operacionPincelFoto(\'borrar\')">🧹 Borrar</button><button type="button" onclick="mxGar.operacionPincelFoto(\'restaurar\')">🖌️ Restaurar</button></div>' +
        '<label for="pincelFoto">Tamaño del pincel</label><input id="pincelFoto" type="range" min="5" max="120" value="30">' +
        '<div class="grid2"><button onclick="mxGar.deshacerRecorteFoto()">↩️ DESHACER TRAZO</button><button onclick="mxGar.cerrarRecorteFoto()">CANCELAR</button></div>' +
        '<button class="foto-editor-save" onclick="mxGar.guardarRecorteFoto()">✅ APLICAR RECORTE</button>' +
        '<div id="estadoRecorteFoto" role="status" aria-live="polite"></div></div></div>';
      document.body.appendChild(editor);
    }
    if (sg && _s.cfg.galeriaUnificada) instalarModalesGaraje(sg,opcionesCategoriasWizard);
  }

  function instalarModalesGaraje(sg,opcionesCategoriasWizard) {
    if(!sg || document.getElementById("garajeWizardModal"))return;
    var gestion=document.createElement("div");
    gestion.id="garajeGestionModal";
    gestion.className="garaje-modal-overlay";
    gestion.hidden=true;
    gestion.setAttribute("role","dialog");
    gestion.setAttribute("aria-modal","true");
    gestion.setAttribute("aria-labelledby","garajeGestionTitulo");
    gestion.innerHTML='<section class="garaje-modal">'+
      '<header><h2 id="garajeGestionTitulo">⚙️ Gestionar Garaje</h2><button type="button" class="garaje-modal-cerrar" aria-label="Cerrar" onclick="mxGar.cerrarModalGaraje(\'garajeGestionModal\')">✕</button></header>'+
      '<div class="garaje-modal-contenido" id="garajeGestionContenido"></div></section>';
    document.body.appendChild(gestion);
    var gestionContenido=gestion.querySelector("#garajeGestionContenido");
    [sg.querySelector(".garaje-nombre-piloto"),sg.querySelector(".garaje-categoria-edicion")].forEach(function(nodo){if(nodo)gestionContenido.appendChild(nodo);});
    var identidad=sg.querySelector("#gMod");
    if(identidad)gestionContenido.appendChild(identidad.closest(".grid2"));
    var clonar=sg.querySelector(".setup-tools");
    if(clonar)gestionContenido.appendChild(clonar);
    var paddock=sg.querySelector(".garaje-paddock");
    if(paddock)gestionContenido.appendChild(paddock);
    var eliminar=sg.querySelector(".garaje-eliminar-moto");
    if(eliminar)gestionContenido.appendChild(eliminar);
    var panelGestion=sg.querySelector(".garaje-gestion");
    if(panelGestion)panelGestion.remove();

    var setupModal=document.createElement("div");
    setupModal.id="garajeSetupModal";
    setupModal.className="garaje-modal-overlay";
    setupModal.hidden=true;
    setupModal.setAttribute("role","dialog");
    setupModal.setAttribute("aria-modal","true");
    setupModal.setAttribute("aria-labelledby","garajeSetupTitulo");
    setupModal.innerHTML='<section class="garaje-modal">'+
      '<header><h2 id="garajeSetupTitulo">🔧 Setup de carrera</h2><button type="button" class="garaje-modal-cerrar" aria-label="Cerrar" onclick="mxGar.cerrarModalGaraje(\'garajeSetupModal\')">✕</button></header>'+
      '<div class="garaje-modal-contenido" id="garajeSetupContenido"></div></section>';
    document.body.appendChild(setupModal);
    var setup=sg.querySelector(".garaje-setup");
    if(setup) {
      setupModal.querySelector("#garajeSetupContenido").appendChild(setup);
      setup.addEventListener("input",function(ev){
        actualizarFichaCarrusel(ev);
        programarBorradorSetup();
        if(ev.target.closest && ev.target.closest(".garaje-setup") && _s.cfg.onSetupPreview)_s.cfg.onSetupPreview();
      });
      setup.addEventListener("change",function(ev){
        actualizarFichaCarrusel(ev);
        programarBorradorSetup();
        if(ev.target.id==="setup_propulsion")actualizarPropulsionGar();
        if(ev.target.id==="gDisc" && _s.cfg.ingeniero)mxIngeniero.previsualizar(true);
        if(ev.target.closest && ev.target.closest(".garaje-setup") && _s.cfg.onSetupPreview)_s.cfg.onSetupPreview();
      });
      setup.addEventListener("click",function(ev){
        var resumen=ev.target.closest && ev.target.closest(".setup-group>summary");
        if(!resumen)return;
        var grupo=resumen.parentElement;
        setTimeout(function(){
          if(!grupo.open)return;
          setup.querySelectorAll(".setup-group[open]").forEach(function(otro){if(otro!==grupo)otro.open=false;});
        },0);
      });
    }

    var mantenimiento=document.createElement("div");
    mantenimiento.id="garajeMantenimientoModal";
    mantenimiento.className="garaje-modal-overlay";
    mantenimiento.hidden=true;
    mantenimiento.setAttribute("role","dialog");
    mantenimiento.setAttribute("aria-modal","true");
    mantenimiento.setAttribute("aria-labelledby","garajeMantenimientoTitulo");
    mantenimiento.innerHTML='<section class="garaje-modal">'+
      '<header><h2 id="garajeMantenimientoTitulo">🛠️ Mantenimiento y baterías</h2><button type="button" class="garaje-modal-cerrar" aria-label="Cerrar" onclick="mxGar.cerrarModalGaraje(\'garajeMantenimientoModal\')">✕</button></header>'+
      '<div class="garaje-modal-contenido" id="garajeMantenimientoContenido"></div></section>';
    document.body.appendChild(mantenimiento);
    var mantenimientoContenido=mantenimiento.querySelector("#garajeMantenimientoContenido");
    var panelMantenimiento=sg.querySelector(".garaje-mantenimiento"), baterias=document.getElementById("parqueBateriasP");
    if(panelMantenimiento)mantenimientoContenido.appendChild(panelMantenimiento);
    if(baterias)mantenimientoContenido.appendChild(baterias);

    var wizard=document.createElement("div");
    wizard.id="garajeWizardModal";
    wizard.className="garaje-modal-overlay";
    wizard.hidden=true;
    wizard.setAttribute("role","dialog");
    wizard.setAttribute("aria-modal","true");
    wizard.setAttribute("aria-labelledby","garajeWizardTitulo");
    wizard.innerHTML='<section class="garaje-modal garaje-wizard">'+
      '<header><div><span class="garaje-wizard-kicker">TALLER · ASISTENTE</span><h2 id="garajeWizardTitulo">Nueva moto</h2></div><button type="button" class="garaje-modal-cerrar" aria-label="Cerrar" onclick="mxGar.cerrarWizardGaraje()">✕</button></header>'+
      '<div class="garaje-modal-contenido">'+
        '<section data-garaje-step="identidad"><p>Cuéntanos qué moto vas a preparar.</p><label for="garajeWizardCategoria">Categoría</label><select id="garajeWizardCategoria">'+opcionesCategoriasWizard+'</select><label for="garajeWizardModelo">Modelo</label><input id="garajeWizardModelo" maxlength="60" placeholder="Losi Promoto-MX"><label for="garajeWizardDorsal">Dorsal</label><input id="garajeWizardDorsal" maxlength="8" inputmode="numeric" placeholder="46"><button type="button" class="garaje-btn-verde garaje-wizard-siguiente" onclick="mxGar.continuarWizardIdentidad()">Siguiente →</button></section>'+
        '<section data-garaje-step="foto" hidden><p id="garajeWizardFotoTexto">Haz una foto clara de la moto para preparar su ficha.</p><button type="button" class="garaje-btn-verde garaje-wizard-siguiente" onclick="mxGar.tomarFotoWizard()">📷 Abrir cámara</button><button type="button" class="garaje-btn-gris" onclick="mxGar.elegirFotoWizard()">Elegir de galería</button><button type="button" class="garaje-btn-gris" onclick="mxGar.cerrarWizardGaraje()">Ahora no</button></section>'+
        '<section data-garaje-step="procesando" hidden><div class="garaje-wizard-loader" aria-hidden="true"></div><p id="garajeWizardProcesando" role="status" aria-live="polite">Preparando foto y colores…</p></section>'+
        '<section data-garaje-step="confirmar" hidden><p class="garaje-wizard-pregunta">¿Todo correcto?</p><div id="garajeWizardResumen" class="garaje-wizard-resumen"></div><div id="garajeWizardFirma"></div><div class="garaje-wizard-acciones"><button type="button" class="garaje-btn-verde" onclick="mxGar.guardarWizardGaraje()">✅ SÍ, GUARDAR MOTO</button><details id="garajeWizardManual"><summary class="garaje-btn-gris">✏️ Ajustar recorte o colores a mano</summary><div class="garaje-wizard-manual"></div></details></div></section>'+
        '<section data-garaje-step="compartir" hidden><p class="garaje-wizard-pregunta">🌍 ¿Quieres compartirla en Paddock?</p><button type="button" class="garaje-btn-naranja" onclick="mxGar.publicarWizardGaraje()">Publicar en Paddock</button><button type="button" class="garaje-btn-gris" onclick="mxGar.cerrarWizardGaraje()">Ahora no</button></section>'+
        '<div id="garajeWizardEstado" role="status" aria-live="polite"></div>'+
      '</div></section>';
    document.body.appendChild(wizard);
    var categoriaWizard=wizard.querySelector("#garajeWizardCategoria"), modeloWizard=wizard.querySelector("#garajeWizardModelo");
    categoriaWizard.addEventListener("change",function(){
      var anterior=this.dataset.categoriaModeloAnterior||"";
      if(modeloWizard.value.trim()===(modelosCategoria[anterior]||""))modeloWizard.value=modelosCategoria[this.value]||"";
      this.dataset.categoriaModeloAnterior=this.value;
    });

    var fotosManual=wizard.querySelector(".garaje-wizard-manual");
    var contenidoWizard=wizard.querySelector(".garaje-modal-contenido");
    ["fotoCamaraNativa","fotoGaleria"].forEach(function(id){var nodo=document.getElementById(id);if(nodo)contenidoWizard.appendChild(nodo);});
    var estadoFotos=document.getElementById("estadoFotosGar");
    if(estadoFotos)fotosManual.appendChild(estadoFotos);
    var tituloFotos=sg.querySelector("#gridFotosGar").previousElementSibling;
    [tituloFotos,sg.querySelector(".foto-acciones-compartidas"),sg.querySelector("#gridFotosGar")].forEach(function(nodo){if(nodo)fotosManual.appendChild(nodo);});
    var boxCap=document.getElementById("boxCapGar");
    if(boxCap)fotosManual.appendChild(boxCap);
    var firma=sg.querySelector(".garaje-firma");
    if(firma)wizard.querySelector("#garajeWizardFirma").appendChild(firma);
    wizard.querySelector("#garajeWizardManual").addEventListener("toggle",function(){
      if(this.open)requestAnimationFrame(function(){centrarFotoSeleccionada(false);});
    });
    var panelFotos=sg.querySelector(".garaje-fotos");
    if(panelFotos)panelFotos.remove();
  }

  function mostrarPasoWizardGaraje(paso) {
    var modal=document.getElementById("garajeWizardModal");
    if(!modal)return;
    modal.querySelectorAll("[data-garaje-step]").forEach(function(panel){panel.hidden=panel.getAttribute("data-garaje-step")!==paso;});
  }

  function actualizarResumenWizardGaraje() {
    var contexto=_wizardGaraje, resumen=document.getElementById("garajeWizardResumen"), firma=document.getElementById("garajeWizardFirma");
    if(!contexto || !contexto.moto || !resumen || !firma)return;
    var moto=contexto.moto, foto=mxFotoHangar(moto), categoria=mxCategoriaMeta(moto.disc);
    resumen.innerHTML=(mxFotoDataValida(foto)?'<img src="'+esc(foto)+'" alt="Foto preparada de '+esc(moto.modelo||"moto")+'">':'<div class="garaje-wizard-sin-foto">Foto pendiente</div>')+
      '<div><strong>'+esc(moto.modelo||"Moto")+'</strong><span>'+esc(categoria?categoria.nombre:moto.disc)+' · Dorsal #'+esc(moto.dorsal||"--")+'</span></div>';
  }

  function procesarFotoWizardGaraje(slot) {
    var contexto=_wizardGaraje, estado=document.getElementById("garajeWizardEstado");
    if(!contexto || !contexto.moto || _s.motos[_s.idx]!==contexto.moto)return Promise.resolve(false);
    contexto.slot=slot;
    mostrarPasoWizardGaraje("procesando");
    estado.textContent="Quitando el fondo y detectando los colores de la moto…";
    return mxGar.quitarFondoIA(slot).then(function(recorteCorrecto){
      if(_wizardGaraje!==contexto)return false;
      if(!recorteCorrecto)return false;
      estado.textContent="Fondo listo. Extrayendo colores…";
      return mxGar.detectarColoresFoto(slot).then(function(colores){return Array.isArray(colores)&&colores.length>0;});
    }).then(function(coloresDetectados){
      if(_wizardGaraje!==contexto)return false;
      contexto.procesado=!!coloresDetectados;
      mostrarPasoWizardGaraje("confirmar");
      actualizarResumenWizardGaraje();
      estado.textContent=coloresDetectados?"Foto recortada y firma de colores detectada. Revisa el resultado antes de guardar.":
        "La foto está guardada, pero el procesado automático no se completó. Puedes ajustar el recorte o los colores manualmente.";
      return !!coloresDetectados;
    }).catch(function(err){
      console.error("No se pudo procesar automáticamente la foto del garaje:",err);
      if(_wizardGaraje===contexto){
        mostrarPasoWizardGaraje("confirmar");
        actualizarResumenWizardGaraje();
        estado.textContent="No se pudo completar el procesado automático: "+err.message+". La foto original se conserva; puedes continuar o ajustar manualmente.";
      }
      return false;
    });
  }

  function actualizarPropulsionGar() {
    var selector=document.getElementById("setup_propulsion"), valor=selector && selector.value || "ELECTRICO";
    document.querySelectorAll("#camposFichaGar [data-propulsion]").forEach(function(el){el.hidden=el.getAttribute("data-propulsion")!==valor;});
    if(typeof window.mxRadioActualizarPropulsion==="function")window.mxRadioActualizarPropulsion();
  }
  function prepararFichaActiva(moto) {
    var actual=document.getElementById("camposFichaGar");
    if(!actual)return;
    var clave=String(moto.disc||"MX").toUpperCase();
    mxFichaSeleccionar(clave);
    if(actual.dataset.disc!==clave) {
      actual.innerHTML=mxFichaFormulario();
      actual.dataset.disc=clave;
      var asistente=document.getElementById("asistenteFichaGar");
      if(asistente)asistente.innerHTML=_s.cfg.ingeniero?mxIngeniero.formulario():"";
    }
  }

  function pintarFotos() {
    var m = _s.motos[_s.idx] || _s.motos[0], fts = Array.isArray(m.fotos) ? m.fotos : ["", "", "", ""], nom = ["LADO IZQ", "LADO DER", "FRONTAL", "DETALLE"];
    var escena = document.getElementById("escenaGaraje");
    if (escena) escena.innerHTML = mxHangarHtml(m, mxFotoHangar(m));
    if (_s.cfg.onGarageChange) _s.cfg.onGarageChange();
    var gridFotos = document.getElementById("gridFotosGar");
    gridFotos.innerHTML = [0, 1, 2, 3].map(function(i) {
      var recorte = Array.isArray(m.fotosRecortadas) && m.fotosRecortadas[i];
      var fotoSeleccionada=typeof _fotoSeleccionada === "number" ? _fotoSeleccionada : 0;
      var seleccion = ' role="button" tabindex="0" aria-label="Seleccionar foto ' + nom[i] + '" aria-pressed="' + (i === fotoSeleccionada) + '" onclick="mxGar.seleccionarFoto(' + i + ')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();mxGar.seleccionarFoto(' + i + ')}"';
      return '<div class="foto-card' + (fts[i] ? ' con-foto' : '') + '"><b>' + nom[i] + '</b>' + (fts[i] ? '<button class="foto-download" type="button" aria-label="Descargar foto ' + nom[i] + ' en PNG" onclick="event.stopPropagation();mxGar.descargarFoto(' + i + ')">⬇️</button><button class="foto-delete" type="button" aria-label="Eliminar foto ' + nom[i] + '" onclick="event.stopPropagation();mxGar.borrarFoto(' + i + ')">🗑️</button>' : '') +
        '<div class="foto-slot checker"' + seleccion + '>' +
        (fts[i] ? '<img src="' + esc(recorte || fts[i]) + '" alt="Foto ' + nom[i] + '" onclick="mxGar.capturarColorFoto(event,' + i + ')">' : '<span>Sin foto</span>') + '</div></div>';
    }).join("");
    if (!gridFotos._mxCarruselFotos) {
      gridFotos._mxCarruselFotos = true;
      gridFotos.addEventListener("scroll", function() {
        if (gridFotos._mxFotoScrollTimer) clearTimeout(gridFotos._mxFotoScrollTimer);
        gridFotos._mxFotoScrollTimer = setTimeout(function() {
          gridFotos._mxFotoScrollTimer = null;
          var centro = gridFotos.getBoundingClientRect().left + gridFotos.clientWidth / 2;
          var indice = 0, distancia = Infinity;
          Array.prototype.forEach.call(gridFotos.children, function(tarjeta, i) {
            var rect = tarjeta.getBoundingClientRect(), delta = Math.abs(rect.left + rect.width / 2 - centro);
            if (delta < distancia) { distancia = delta; indice = i; }
          });
          if (indice !== _fotoSeleccionada) {
            _fotoSeleccionada = indice;
            actualizarSeleccionFoto();
          }
        }, 90);
      }, {passive:true});
    }
    actualizarSeleccionFoto();
    if (_s.cfg.galeriaUnificada) pintarCarrusel();
  }

  function slotsFotoCarrusel(moto) {
    return (Array.isArray(moto.fotos) ? moto.fotos : []).map(function(foto,i){ return foto ? i : -1; }).filter(function(i){ return i >= 0; });
  }
  function fotoCarrusel(moto, slot) {
    return (moto.fotosRecortadas && moto.fotosRecortadas[slot]) || (moto.fotos && moto.fotos[slot]) || "";
  }
  function pintarCarrusel() {
    var carrusel = document.querySelector(".garaje-carrusel");
    if (!carrusel) return;
    carrusel.innerHTML = indicesVehiculosCategoria().map(function(i) {
      var moto=_s.motos[i], tipo=mxEtiquetaVehiculo(moto.disc), categoria=mxCategoriaMeta(moto.disc), complemento=tipo==="coche"?"del coche":"de la moto";
      var slots = slotsFotoCarrusel(moto), slot = i === _s.idx && slots.indexOf(_fotoCarrusel) >= 0 ? _fotoCarrusel : null;
      var foto = slot === null ? mxFotoHangar(moto) : fotoCarrusel(moto,slot);
      var imagen = mxFotoDataValida(foto) ? '<img src="' + esc(foto) + '" alt="Foto '+complemento+' · ' + esc(moto.modelo || "vehículo") + '">' : '<div class="garaje-carrusel-sin-foto">Sin foto '+complemento+'</div>';
      return '<article class="garaje-ficha-moto' + (i === _s.idx ? ' activa' : '') + '" data-moto-indice="' + i + '" role="group" aria-label="Ficha de ' + esc(moto.modelo || "vehículo") + ' · '+tipo+'" onclick="mxGar.seleccionarMotoCarrusel(' + i + ')">' +
        '<button type="button" class="garaje-ficha-titulo" aria-pressed="' + (i === _s.idx) + '" onclick="event.stopPropagation();mxGar.seleccionarMotoCarrusel(' + i + ')">' + esc(moto.modelo || "Vehículo") + ' · #' + esc(moto.dorsal || "--") + '</button>' +
        '<span class="garaje-ficha-categoria">'+esc(categoria?categoria.nombre:moto.disc)+'</span>' +
        (i === _s.idx && _s.cfg.mostrarModelos3D !== false ? '<div id="selectorModelo3DGar" class="selector-modelo3d"></div>' : '') +
        '<div class="garaje-ficha-imagen">' + imagen + '</div>' +
        (i === _s.idx ? '<div class="garaje-ficha-acciones-foto"><button type="button" onclick="event.stopPropagation();mxGar.alternarFotoCarrusel(-1)"' + (slots.length < 2 ? ' disabled' : '') + '>‹ Foto anterior</button><button type="button" onclick="event.stopPropagation();mxGar.alternarFotoCarrusel(1)"' + (slots.length < 2 ? ' disabled' : '') + '>Foto siguiente ›</button></div>' +
          '<div class="garaje-valoracion"></div><div class="garaje-ficha-detalle"></div>' : '') + '</article>';
    }).join("");
    actualizarFichaCarrusel();
    pintarSelectorModelo3D();
    centrarMotoCarrusel();
  }
  function modelosCarrusel3D(moto) {
    var actual=mxModelos.seleccion(moto), lista=[];
    var disc=String(moto.disc||"MX").toUpperCase();
    mxModelos.disponibles().forEach(function(item){
      if(item.url==="models/rally-car.glb")return;
      if(item.modelo.disciplina ? item.modelo.disciplina!==disc : disc!=="MX" && disc!=="SM")return;
      var indice=lista.findIndex(function(existente){return existente.modelo===item.modelo;});
      if(indice<0)lista.push(item);
      else if(item.url===actual)lista[indice]=item;
    });
    return lista;
  }
  function pintarSelectorModelo3D() {
    if (_s.cfg.mostrarModelos3D === false) return;
    var garaje=document.getElementById("selectorModelo3DGar"), taller=document.getElementById("selectorModelo3DTaller"), moto=_s.motos[_s.idx];
    if((!garaje && !taller) || !moto || typeof mxModelos==="undefined")return;
    var rally=typeof modoRally!=="undefined" && modoRally, seleccion=moto.modelo3d || "";
    var disc=String(moto.disc||"MX").toUpperCase(), tt=disc==="TT_1_8" || disc==="TT_1_10";
    var items=modelosCarrusel3D(moto), encontrado=items.some(function(item){return item.url===seleccion;});
    var opciones='<option value="">Automático según modalidad</option>'+
      items.map(function(item){
        return '<option value="'+esc(item.url)+'"'+(item.url===seleccion?' selected':'')+'>'+esc(item.modelo.nombre)+' ('+esc(item.url.slice(7))+')</option>';
      }).join("");
    if(seleccion && !encontrado)opciones+='<option value="'+esc(seleccion)+'" selected disabled>Modelo guardado no disponible</option>';
    var estado=rally?'Demo Rally: Toyota GR Yaris.':location.protocol==="file:"?'Abre la app mediante localhost o HTTPS para cargar los modelos 3D.':
      !mxModelos.terminada()?'Comprobando modelos disponibles…':mxModelos.fallo()?'Algunos modelos no se pudieron comprobar; revisa la conexión.':!items.length?(tt?'Usa MI FOTO REAL; modelo 3D opcional aún no disponible.':'No se encontraron modelos disponibles.'):'La elección se guarda en este dispositivo.';
    if(garaje) {
      garaje.innerHTML='<label for="modelo3DGar">'+(mxCategoriaMeta(moto.disc).tipo==="coche"?"🚗":"🏍️")+' Modelo 3D</label><select id="modelo3DGar" onclick="event.stopPropagation()" onchange="event.stopPropagation();mxGar.cambiarModelo3D(this.value)"'+(rally?' disabled':'')+'>'+opciones+'</select>'+
        '<div role="status" class="selector-modelo3d-estado">'+esc(estado)+'</div>';
    }
    if(taller) {
      var lista=modelosCarrusel3D(moto), actual=lista.length?mxModelos.seleccion(moto):"", modelo=actual?mxModelos.buscar(actual):null;
      if(!rally && !tt && location.protocol!=="file:" && mxModelos.terminada() && !mxModelos.fallo() && !lista.length)
        estado="No se encontraron modelos de moto disponibles.";
      var nombre=modelo?(modelo.nombreCorto || modelo.nombre):"Modelo 3D no disponible";
      var deshabilitado=rally || lista.length<2;
      var aviso=location.protocol==="file:" || (mxModelos.terminada() && (mxModelos.fallo() || (!rally && !tt && !lista.length)));
      taller.innerHTML='<button id="modelo3DAnterior" type="button" aria-label="Modelo anterior" onclick="mxGar.avanzarModelo3D(-1)"'+(deshabilitado?' disabled':'')+'>◀</button>'+
        '<span class="modelo3d-nombre" aria-live="polite" title="'+esc(estado)+'">'+esc(nombre)+'</span>'+
        '<button id="modelo3DSiguiente" type="button" aria-label="Modelo siguiente" onclick="mxGar.avanzarModelo3D(1)"'+(deshabilitado?' disabled':'')+'>▶</button>'+
        '<span class="'+(aviso?'modelo3d-aviso':'modelo3d-estado-accesible')+'" role="status">'+esc(estado)+'</span>';
    }
    if(!mxModelos.terminada())mxModelos.cargar().then(function(){
      pintarSelectorModelo3D();
      if(_s.cfg.onGarageChange)_s.cfg.onGarageChange();
    });
  }
  function actualizarFichaCarrusel(ev) {
    if (ev && (!ev.target.closest || !ev.target.closest(".garaje-setup"))) return;
    var carrusel = document.querySelector(".garaje-carrusel"), moto = _s.motos[_s.idx];
    if (!carrusel || !moto) return;
    var detalle = carrusel.querySelector(".activa .garaje-ficha-detalle"), valoracion = carrusel.querySelector(".activa .garaje-valoracion");
    if (!detalle || !valoracion) return;
    var ficha = _s.cfg.ingeniero ? mxIngeniero.fichaActual() : (moto.setup && moto.setup.ficha || {});
    var vista = Object.assign({}, moto, {disc:ficha.disc || moto.disc, setup:Object.assign({}, moto.setup, {ficha:Object.assign({}, moto.setup && moto.setup.ficha, ficha)})});
    var coche=mxCategoriaMeta(moto.disc).tipo==="coche";
    detalle.innerHTML = '<b>📋 REGLAJES '+(coche?'DEL COCHE':'DE LA MOTO')+'</b><div class="garaje-ficha-reglajes">' + mxFichaHtml(vista,true) + '</div>';
    valoracion.textContent = (typeof modoRally!=="undefined"&&modoRally?"🎙️ Copiloto · ":"🎙️ Ingeniero · ") + (_s.cfg.ingeniero ? mxIngeniero.resumenSetup() : "Valoración no disponible.");
  }
  function programarBorradorSetup() {
    if (_timerBorradorSetup) clearTimeout(_timerBorradorSetup);
    _timerBorradorSetup = setTimeout(persistirSetupLocal, 350);
  }
  function persistirSetupLocal() {
    if (_timerBorradorSetup) clearTimeout(_timerBorradorSetup);
    _timerBorradorSetup = null;
    var moto = _s.motos[_s.idx], fichaEl = document.getElementById("camposFichaGar");
    if (!moto || !fichaEl) return false;
    var ficha = Object.assign({}, moto.setup && moto.setup.ficha || {});
    if (typeof MX_FICHA_GRUPOS !== "undefined") MX_FICHA_GRUPOS.forEach(function(grupo) {
      grupo.campos.forEach(function(campo) {
        if (campo.key === "disc") return;
        var el = document.getElementById(campo.id || "setup_" + campo.key);
        if (!el) return;
        var valor = String(el.value || "").trim();
        if (campo.key === "grosorLean") {
          var manual = document.getElementById("setup_grosorLean_mm");
          if (manual && manual.value.trim()) valor = manual.value.trim() + " mm";
        }
        ficha[campo.key] = valor;
      });
    });
    var disc = document.getElementById("gDisc");
    if (disc && disc.value) moto.disc = disc.value;
    moto.setup = moto.setup || {};
    var anterior = {terr:"gTerr",horq:"gHorq",amort:"gAmort",des:"gDes",neum:"gNeum",gyro:"gGyroLegacy"};
    Object.keys(anterior).forEach(function(clave) {
      var el = document.getElementById(anterior[clave]);
      if (el) moto.setup[clave] = el.value.trim();
    });
    moto.setup = Object.assign({}, moto.setup || {}, {ficha:ficha});
    if (!saveMotos()) return false;
    _estadoSetup = "Borrador guardado en este móvil. Pulsa GUARDAR para sincronizarlo.";
    var estado = document.getElementById("gEstadoSetup");
    if (estado) estado.textContent = _estadoSetup;
    return true;
  }
  function centrarMotoCarrusel() {
    var carrusel = document.querySelector(".garaje-carrusel"), tarjeta = carrusel && carrusel.querySelector(".garaje-ficha-moto.activa");
    if (!tarjeta || !carrusel.clientWidth) return;
    var centro = carrusel.getBoundingClientRect().left + carrusel.clientWidth / 2, rect = tarjeta.getBoundingClientRect();
    carrusel.scrollLeft += (rect.left + rect.width / 2) - centro;
  }

  function centrarFotoSeleccionada(suave) {
    var grid = document.getElementById("gridFotosGar"), tarjeta = grid && grid.children[_fotoSeleccionada];
    if (!tarjeta || !grid.clientWidth) return;
    var gridRect = grid.getBoundingClientRect(), tarjetaRect = tarjeta.getBoundingClientRect();
    var left = grid.scrollLeft + tarjetaRect.left - gridRect.left - (grid.clientWidth - tarjeta.clientWidth) / 2;
    grid.scrollTo({left:left, behavior:suave ? "smooth" : "auto"});
  }

  function actualizarSeleccionFoto() {
    var indiceFoto=typeof _fotoSeleccionada === "number" ? _fotoSeleccionada : 0;
    var m = _s.motos[_s.idx] || _s.motos[0], foto = m.fotos && m.fotos[indiceFoto];
    var recorte = m.fotosRecortadas && m.fotosRecortadas[indiceFoto];
    if (typeof document.querySelectorAll !== "function") return;
    document.querySelectorAll("#gridFotosGar .foto-slot").forEach(function(el,i){
      el.setAttribute("aria-pressed", i === indiceFoto ? "true" : "false");
      if (el.parentElement) el.parentElement.classList.toggle("seleccionada", i === indiceFoto);
    });
    document.querySelectorAll(".foto-acciones-compartidas [data-foto-accion]").forEach(function(el){
      var accion = el.getAttribute("data-foto-accion");
      el.disabled = accion === "restaurarFotoOriginal" ? !recorte : ["quitarFondoIA","abrirEditorFoto","quitarCaballete","borrarFoto"].indexOf(accion) >= 0 && !foto;
    });
    if (typeof document.getElementById === "function") {
      ["btnCuentagotasFoto","btnDetectarColorFoto"].forEach(function(id) {
        var botonColor=document.getElementById(id);
        if (botonColor) botonColor.disabled=!foto;
      });
    }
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
    _s: _s, _setupTxt: setupTxt, _pintarMuestras: pintarMuestras, _saveMotos: saveMotos, _saveHist: saveHist, claveHistorial:claveHistorial,
    guardarHistorialLocal:guardarHistorialLocal, guardarTelemetriasHistorial:guardarTelemetriasHistorial,
    esperarHistorialTelemetria:function(){return _historialTelemetriaReady;},
    guardarTelemetriaHistorial:function(meta,datos,disc){
      if(!meta || !meta.id || !datos) return Promise.reject(new Error("Faltan datos de telemetría para guardarlos."));
      return operarTelemetriaHistorial("put",claveTelemetriaHistorial(meta,disc),datos);
    },
    hidratarTelemetriaHistorial:hidratarTelemetriaHistorial,
    separarHistorialCategorias:separarHistorialCategorias,
    cargarCategoriasNube:cargarCategoriasNube,
    sincronizarEtiquetaBLE:encolarCategoriaNube,
    sincronizarTandaNube:sincronizarTandaNube,
    colorMoto3D: colorMoto3D, colorHex3D: colorHex3D,
    abrirSeccionGaraje:function(nombre) {
      var panel=document.querySelector(".garaje-setup");
      if(nombre!=="setup"||!panel)return;
      var modal=document.getElementById("garajeSetupModal");
      if(modal){modal.hidden=false;modal.style.display="flex";}
      panel.open=true;
      panel.scrollIntoView({behavior:"smooth",block:"start"});
    },
    abrirGestionGaraje:function() {
      var modal=document.getElementById("garajeGestionModal");
      if(modal){modal.hidden=false;modal.style.display="flex";}
    },
    abrirMantenimientoGaraje:function() {
      var modal=document.getElementById("garajeMantenimientoModal");
      if(modal){modal.hidden=false;modal.style.display="flex";}
      var panel=document.querySelector("#garajeMantenimientoContenido .garaje-mantenimiento");
      var baterias=document.getElementById("parqueBateriasP");
      if(panel)panel.open=true;
      if(baterias)baterias.open=true;
    },
    cerrarModalGaraje:function(id) {
      var modal=document.getElementById(id);
      if(modal){modal.hidden=true;modal.style.removeProperty("display");}
    },
    abrirAsistenteFoto:function() {
      var moto=_s.motos[_s.idx];
      if(!moto)return false;
      var slot=Number.isInteger(moto.fotoShowroomSlot)&&moto.fotoShowroomSlot>=0&&moto.fotoShowroomSlot<4?moto.fotoShowroomSlot:0;
      if(!moto.fotos || !moto.fotos[slot]) {
        var disponible=Array.isArray(moto.fotos)?moto.fotos.findIndex(Boolean):-1;
        if(disponible>=0)slot=disponible;
      }
      _fotoSeleccionada=slot;
      _wizardGaraje={tipo:"foto",moto:moto,slot:slot,procesado:false};
      var titulo=document.getElementById("garajeWizardTitulo");
      if(titulo)titulo.textContent="Actualizar foto y colores";
      mostrarPasoWizardGaraje("foto");
      actualizarResumenWizardGaraje();
      var modal=document.getElementById("garajeWizardModal");
      if(modal){modal.hidden=false;modal.style.display="flex";}
      document.getElementById("garajeWizardEstado").textContent="Captura o elige una foto lateral o frontal de la moto.";
      this.tomarFotoWizard();
      return true;
    },
    abrirWizardMoto:function() {
      var modal=document.getElementById("garajeWizardModal"), moto=_s.motos[_s.idx]||{};
      if(!modal)return false;
      _wizardGaraje={tipo:"nueva",moto:null,slot:0,procesado:false};
      document.getElementById("garajeWizardTitulo").textContent="Nueva moto";
      var categoria=document.getElementById("garajeWizardCategoria");
      var modelo=document.getElementById("garajeWizardModelo");
      var dorsal=document.getElementById("garajeWizardDorsal");
      categoria.value=Object.prototype.hasOwnProperty.call(modelosCategoria,moto.disc)?moto.disc:"MX";
      modelo.value=modelosCategoria[categoria.value]||"";
      categoria.dataset.categoriaModeloAnterior=categoria.value;
      dorsal.value="";
      mostrarPasoWizardGaraje("identidad");
      document.getElementById("garajeWizardEstado").textContent="";
      modal.hidden=false;
      modal.style.display="flex";
      modelo.focus();
      return true;
    },
    continuarWizardIdentidad:function() {
      var categoria=document.getElementById("garajeWizardCategoria").value;
      var modelo=document.getElementById("garajeWizardModelo").value.trim();
      var dorsal=document.getElementById("garajeWizardDorsal").value.trim()||"1";
      var estado=document.getElementById("garajeWizardEstado");
      if(!Object.prototype.hasOwnProperty.call(modelosCategoria,categoria)||!modelo) {
        estado.textContent="Selecciona una categoría y escribe el modelo de la moto.";
        return false;
      }
      if(_s.cfg.puedeCambiarCategoria && categoria!==_s.motos[_s.idx].disc && !_s.cfg.puedeCambiarCategoria()) {
        estado.textContent="Detén la sesión antes de crear una moto de otra categoría.";
        return false;
      }
      if(!this.nuevaMoto(modelo,dorsal,categoria)) {
        estado.textContent="No se pudo crear la moto en este dispositivo.";
        return false;
      }
      _wizardGaraje={tipo:"nueva",moto:_s.motos[_s.idx],slot:0,procesado:false};
      document.getElementById("garajeWizardTitulo").textContent="Captura rápida";
      document.getElementById("garajeWizardFotoTexto").textContent="Haz una foto clara de la moto para preparar su ficha.";
      mostrarPasoWizardGaraje("foto");
      estado.textContent="Ficha creada. Abriendo la cámara…";
      this.tomarFotoWizard();
      return true;
    },
    tomarFotoWizard:function() {
      if(!_wizardGaraje || !_wizardGaraje.moto || _s.motos[_s.idx]!==_wizardGaraje.moto)return false;
      _fotoSeleccionada=_wizardGaraje.slot;
      this.abrirCamFoto(_wizardGaraje.slot);
      return true;
    },
    elegirFotoWizard:function() {
      if(!_wizardGaraje || !_wizardGaraje.moto || _s.motos[_s.idx]!==_wizardGaraje.moto)return false;
      _fotoSeleccionada=_wizardGaraje.slot;
      this.abrirGaleriaFoto(_wizardGaraje.slot);
      return true;
    },
    cerrarWizardGaraje:function() {
      var modal=document.getElementById("garajeWizardModal");
      if(modal){modal.hidden=true;modal.style.removeProperty("display");}
      _wizardGaraje=null;
    },
    guardarWizardGaraje:function() {
      var contexto=_wizardGaraje, estado=document.getElementById("garajeWizardEstado");
      if(!contexto || !contexto.moto || _s.motos[_s.idx]!==contexto.moto) {
        estado.textContent="La moto activa cambió. Vuelve a abrir el asistente antes de guardar.";
        return false;
      }
      var moto=contexto.moto, coloresAnteriores=moto.colores, pinturaAnterior=moto.color3d;
      moto.colores=_s.cols.slice();
      if(_s.cols.length) {
        var pintura=this.colorHex3D(_s.cols[0]);
        if(pintura)moto.color3d=pintura;
      }
      if(!saveMotos()) {
        moto.colores=coloresAnteriores;
        moto.color3d=pinturaAnterior;
        estado.textContent="No se pudo guardar la moto. Libera espacio o revisa los permisos de almacenamiento.";
        return false;
      }
      contexto.confirmado=true;
      this.subirNube();
      encolarCategoriaNube(contexto.moto);
      if(contexto.tipo==="nueva") {
        document.getElementById("garajeWizardTitulo").textContent="Moto guardada";
        mostrarPasoWizardGaraje("compartir");
        estado.textContent="La moto se guardó en el garaje.";
      } else {
        estado.textContent="Foto y colores guardados.";
        this.cerrarWizardGaraje();
      }
      return true;
    },
    publicarWizardGaraje:function() {
      this.publicarPaddock();
      this.cerrarWizardGaraje();
    },
    aplicarColorCapturado3D: function(color) {
      var hex=colorHex3D(color);
      if (!hex) throw new Error("No se pudo interpretar el color para el visor 3D.");
      return this.cambiarPintura3D(hex);
    },
    persistirSetupLocal: function() {
     if (!_timerBorradorSetup) return false;
     return persistirSetupLocal();
    },
    actualizarFichaCarrusel: actualizarFichaCarrusel,
    seleccionarFoto: function(indice) {
      if (!Number.isInteger(indice) || indice < 0 || indice > 3) throw new RangeError("Foto no válida.");
      _fotoSeleccionada = indice;
      actualizarSeleccionFoto();
     centrarFotoSeleccionada(true);
    },
    activarCuentagotas: function() {
      _cuentagotasActivo = !_cuentagotasActivo;
      var estado=document.getElementById("estadoFotosGar");
      estado.textContent=_cuentagotasActivo?"Cuentagotas activo: toca un color en la foto seleccionada.":"Cuentagotas desactivado.";
    },
    capturarColorFoto: function(ev, slot) {
      if (!_cuentagotasActivo) return;
      ev.preventDefault(); ev.stopPropagation();
      var img=ev.currentTarget, rect=img.getBoundingClientRect(), x=Math.max(0,Math.min(img.naturalWidth-1,Math.floor((ev.clientX-rect.left)*img.naturalWidth/rect.width))),
        y=Math.max(0,Math.min(img.naturalHeight-1,Math.floor((ev.clientY-rect.top)*img.naturalHeight/rect.height))), cv=document.createElement("canvas");
      cv.width=img.naturalWidth; cv.height=img.naturalHeight;
      try {
        var cx=cv.getContext("2d",{willReadFrequently:true});cx.drawImage(img,0,0);
        var pixel=cx.getImageData(x,y,1,1).data, zona=y<img.naturalHeight/2?"SUP":"INF";
        if (this.addCol(pixel[0],pixel[1],pixel[2],zona)===false) {
          document.getElementById("estadoFotosGar").textContent="La firma está pendiente y no se pudo guardar el color 3D.";
          return;
        }
        _cuentagotasActivo=false;
        document.getElementById("estadoFotosGar").textContent="Color capturado desde la foto. Pulsa Guardar firma para conservarlo.";
      } catch(err) {
        document.getElementById("estadoFotosGar").textContent="No se pudo leer ese píxel: "+err.message;
      }
    },
    detectarColoresFoto: function(slot) {
      var moto=_s.motos[_s.idx], indice=Number.isInteger(slot)?slot:_fotoSeleccionada, fuente=moto&&moto.fotosRecortadas&&moto.fotosRecortadas[indice];
      var estado=document.getElementById("estadoFotosGar");
      if(!fuente){estado.textContent="Selecciona una foto y aplica Fondo IA antes de detectar colores.";return Promise.resolve(null);}
      var img=new Image(), self=this;
      return new Promise(function(resolve){
        img.onload=function(){
          if(_s.motos[_s.idx]!==moto || !moto.fotosRecortadas || moto.fotosRecortadas[indice]!==fuente){
            estado.textContent="La foto o la moto cambió; vuelve a detectar los colores.";
            resolve(null);
            return;
          }
          try {
            var cv=document.createElement("canvas"),escala=Math.min(1,240/img.naturalWidth,160/img.naturalHeight);
            cv.width=Math.max(1,Math.round(img.naturalWidth*escala));cv.height=Math.max(1,Math.round(img.naturalHeight*escala));
            var cx=cv.getContext("2d",{willReadFrequently:true});cx.drawImage(img,0,0,cv.width,cv.height);
            var pixels=cx.getImageData(0,0,cv.width,cv.height).data, cubetas={};
            for(var y=0;y<cv.height;y+=2)for(var x=0;x<cv.width;x+=2){
              var k=(y*cv.width+x)*4;
              if(pixels[k+3]<=200)continue;
              var r=pixels[k],g=pixels[k+1],b=pixels[k+2],color=mxAnalizarColorVivo(r,g,b);
              if(!color)continue;
              var zona=y<cv.height/2?"SUP":"INF",clave=zona+"_"+color.nombre+"_"+Math.round(r/32)+"_"+Math.round(g/32)+"_"+Math.round(b/32);
              if(!cubetas[clave])cubetas[clave]={cnt:0,r:0,g:0,b:0,zona:zona};
              cubetas[clave].cnt++;cubetas[clave].r+=r;cubetas[clave].g+=g;cubetas[clave].b+=b;
            }
            var arr=Object.keys(cubetas).map(function(key){
              var c=cubetas[key],r=Math.round(c.r/c.cnt),g=Math.round(c.g/c.cnt),b=Math.round(c.b/c.cnt);
              return {cnt:c.cnt,r:r,g:g,b:b,zona:c.zona,hex:"rgb("+r+","+g+","+b+")",lab:rgbLab(r,g,b)};
            }).filter(function(c){return c.cnt>=Math.max(3,Math.floor(cv.width*cv.height*0.0007));}).sort(function(a,b){return b.cnt-a.cnt;}).slice(0,6);
            if(!arr.length){estado.textContent="El clasificador Antena no encontró colores suficientemente dominantes en el recorte.";resolve(null);return;}
            _s.cols=arr;self._pintarMuestras();
            if (self.aplicarColorCapturado3D(arr[0])===false) {
              estado.textContent="Colores detectados, pero no se pudo guardar el color 3D.";
              resolve(null);
              return;
            }
            estado.textContent="Colores detectados en el recorte con el clasificador Antena. Revisa la firma y pulsa Guardar.";
            resolve(arr);
          } catch(err) {
            console.error("No se pudieron analizar los colores de la foto:",err);
            estado.textContent="No se pudieron analizar los colores: "+err.message;
            resolve(null);
          }
        };
        img.onerror=function(){estado.textContent="No se pudo cargar el recorte para analizar sus colores.";resolve(null);};
        img.src=fuente;
      });
    },
    addManualCol: function() {
      var hex=document.getElementById("manualColGar").value, r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
      this.addCol(r,g,b,"INF");
    },
    eliminarMoto: function() {
      var moto=_s.motos[_s.idx];
      if(!moto||_eliminandoCategoria||!confirm("¿Eliminar "+(moto.modelo||"este vehículo")+" del garaje y de su copia de la cuenta? Las fotos locales también se eliminarán."))return Promise.resolve(false);
      if(_s.cfg.puedeCambiarCategoria && !_s.cfg.puedeCambiarCategoria()){alert("Detén la sesión antes de eliminar el vehículo activo.");return Promise.resolve(false);}
      if(!_s.cfg.demo && !_categoriasCargadas){alert("Primero hay que recuperar las categorías de la cuenta para eliminar el vehículo sin perder cambios.");return Promise.resolve(false);}
      var self=this;
      _eliminandoCategoria=true;
      var operacion=_categoriaCola.then(function(){
        if(_s.cfg.demo)return;
        var ruta=FB_ROOT+"/pilotos/"+encodeURIComponent(_s.cfg.uid)+"/categorias/"+moto.disc+"/vehiculos/"+moto.mxVehiculoId+".json";
        return mxTransaccionFirebase(ruta,function(actual){
          if(!actual)return;
          if(Number(actual.actualizadoTs)>Number(moto.mxSyncCategoriaTs||0))throw new Error("El vehículo cambió en otro dispositivo; no se ha eliminado.");
          return null;
        });
      }).then(function(){
        var indice=_s.motos.indexOf(moto);
        if(indice<0)throw new Error("El vehículo ya no está en el garaje.");
        var motosAnteriores=_s.motos.slice(), indiceAnterior=_s.idx, activo=_s.motos[_s.idx];
        _s.motos.splice(indice,1);
        if(!_s.motos.length)_s.motos.push(migrarReglajesLosi({modelo:"Losi Promoto-MX",dorsal:"1",disc:"MX",colores:[],fotos:["","","",""],vtas:0,setup:{}}));
        _s.idx=activo===moto?Math.min(indice,_s.motos.length-1):_s.motos.indexOf(activo);
        if(!saveMotos()){
          _s.motos=motosAnteriores;_s.idx=indiceAnterior;moto.mxSyncCategoriaFirma="";
          encolarCategoriaNube(moto);
          throw new Error("No se pudo guardar la eliminación local; se intentará recuperar la copia de la cuenta.");
        }
        if(_s.motos[_s.idx].disc!==moto.disc && !_s.cfg.demo)cargarHistorialActual();
        if(typeof modoRally!=="undefined")modoRally=_s.motos[_s.idx].disc==="RALLY";
        if(typeof modoPistaDemo!=="undefined")modoPistaDemo=_s.motos[_s.idx].disc==="PISTA_1_5";
        if(!_s.cfg.demo)localStorage.setItem("mxp_categoria_"+_s.cfg.uid,mxCategoriaId(_s.motos[_s.idx].disc));
        self.pintarGaraje();self.subirNube();
        return true;
      }).catch(function(err){
        console.error("No se pudo eliminar el vehículo:",err);
        alert("No se pudo completar la eliminación: "+err.message);
        return false;
      }).finally(function(){_eliminandoCategoria=false;});
      _categoriaCola=operacion.then(function(){});
      return operacion;
    },
    accionFotoSeleccionada: function(accion) {
      if (["abrirCamFoto","abrirGaleriaFoto","quitarFondoIA","abrirEditorFoto","quitarCaballete","restaurarFotoOriginal","borrarFoto"].indexOf(accion) < 0) throw new Error("Acción de foto no válida.");
      return this[accion](_fotoSeleccionada);
    },
    seleccionarMotoCarrusel: function(indice) {
      if (!Number.isInteger(indice) || indice < 0 || indice >= _s.motos.length) throw new RangeError("Moto no válida.");
      if (indice !== _s.idx) this.cambiarMoto(indice);
      else centrarMotoCarrusel();
    },
    desplazarCarrusel: function() {
      if (_timerCarrusel) clearTimeout(_timerCarrusel);
      _timerCarrusel = setTimeout(function() {
        _timerCarrusel = null;
        var carrusel = document.querySelector(".garaje-carrusel");
        if (!carrusel || !carrusel.clientWidth) return;
        var centro = carrusel.getBoundingClientRect().left + carrusel.clientWidth / 2, mejor = -1, distancia = Infinity;
        carrusel.querySelectorAll(".garaje-ficha-moto").forEach(function(tarjeta,i) {
          var rect = tarjeta.getBoundingClientRect(), delta = Math.abs(rect.left + rect.width / 2 - centro);
          if (delta < distancia) { distancia = delta; mejor = i; }
        });
        if (mejor >= 0 && mejor !== _s.idx) mxGar.cambiarMoto(mejor);
      }, 180);
    },
    alternarFotoCarrusel: function(direccion) {
      var moto = _s.motos[_s.idx], slots = slotsFotoCarrusel(moto);
      if (slots.length < 2) return;
      var actual = slots.indexOf(_fotoCarrusel);
      if (actual < 0) {
        var principal = mxFotoHangar(moto);
        actual = slots.findIndex(function(i){ return fotoCarrusel(moto,i) === principal; });
        if (actual < 0) actual = 0;
      }
      _fotoCarrusel = slots[(actual + (direccion < 0 ? -1 : 1) + slots.length) % slots.length];
      var carrusel = document.querySelector(".garaje-carrusel"), imagen = carrusel && carrusel.querySelector(".activa .garaje-ficha-imagen");
      var foto = fotoCarrusel(moto,_fotoCarrusel);
      var complemento=mxEtiquetaVehiculo(moto.disc)==="coche"?"del coche":"de la moto";
      if (imagen) imagen.innerHTML = mxFotoDataValida(foto) ? '<img src="' + esc(foto) + '" alt="Foto '+complemento+' · ' + esc(moto.modelo || "vehículo") + '">' : '<div class="garaje-carrusel-sin-foto">Sin foto '+complemento+'</div>';
    },
    init: function(cfg) {
      _s.cfg = cfg || {};
      if(_s.cfg.demo)estadoCategorias("");
      var avisoPrivacidad=document.getElementById("avisoPrivacidadCategoriasP");
      if(avisoPrivacidad)avisoPrivacidad.hidden=true;
      loadLocal();
      if (Number.isInteger(_s.cfg.motoInicial) && _s.cfg.motoInicial >= 0 && _s.cfg.motoInicial < _s.motos.length) _s.idx = _s.cfg.motoInicial;
      if(!_s.cfg.demo && _s.cfg.categoriaInicial && Object.prototype.hasOwnProperty.call(modelosCategoria,mxCategoriaDisc(_s.cfg.categoriaInicial))) {
        var categoriaInicial=mxCategoriaDisc(_s.cfg.categoriaInicial);
        var indice=_s.motos.findIndex(function(m){return m.disc===categoriaInicial;});
        if(indice<0) {
          _s.motos.push(migrarReglajesLosi({modelo:modelosCategoria[categoriaInicial],dorsal:"1",disc:categoriaInicial,colores:[],fotos:["","","",""],vtas:0,setup:{ficha:{chasis:modelosCategoria[categoriaInicial],terreno:terrenoCategoria[categoriaInicial]}}}));
          if(!saveMotos())throw new Error("No se pudo guardar la categoría inicial.");
          indice=_s.motos.length-1;
        }
        _s.idx=indice;
      }
      migrarHistorialCategorias();
      cargarHistorialActual();
      if(typeof modoRally!=="undefined")modoRally=_s.motos[_s.idx].disc==="RALLY";
      if(typeof modoPistaDemo!=="undefined")modoPistaDemo=_s.motos[_s.idx].disc==="PISTA_1_5";
      mxFichaSeleccionar((_s.motos[_s.idx]||{}).disc);
      injectUI();
      if (this._initColor) this._initColor();
      if (this._initTiempos) this._initTiempos();
      this.actualizarRango();
      this.pintarGaraje();
      if(!_s.cfg.demo)_historialTelemetriaReady=migrarTelemetriaHistorial().catch(function(err){
        console.error("No se pudo migrar la telemetría BLE del historial:",err);
        estadoCategorias("No se pudo mover la telemetría BLE al almacenamiento ampliado: "+err.message);
      });
    },
    recargarLocal: function(indice) {
      loadLocal();
      _s.idx = Number.isInteger(indice) && indice >= 0 && indice < _s.motos.length ? indice : 0;
      migrarHistorialCategorias();cargarHistorialActual();
      this.actualizarRango();
      this.pintarGaraje();
    },
    getDorsal: function() { return String((_s.motos[_s.idx] && _s.motos[_s.idx].dorsal) || "").trim() || "1"; },
    actualizarRango: function() {
      var tot=0, evaluadas=0, limpias=0;
      _s.hist.forEach(function(d){
        var vueltas=Array.isArray(d.vtas)?d.vtas:[], conocidas={};
        tot+=vueltas.filter(function(v){return Number(v&&typeof v==="object"?v.ms:v)>0;}).length;
        (Array.isArray(d.tandas)?d.tandas:[]).forEach(function(t){
          if(!t||!Array.isArray(t.incidentes))return;
          var desde=Number(t.desde),hasta=Number(t.hasta);
          if(!Number.isInteger(desde)||!Number.isInteger(hasta)||desde<0||hasta<=desde)return;
          for(var i=desde;i<Math.min(hasta,vueltas.length);i++){
            if(i-desde>=t.incidentes.length||!(Number(vueltas[i]&&typeof vueltas[i]==="object"?vueltas[i].ms:vueltas[i])>0))continue;
            var incidente=t.incidentes[i-desde], tipo=typeof incidente==="string"?incidente:incidente&&(incidente.tipo||incidente.incidente||incidente.texto)||"";
            conocidas[i]=conocidas[i]!==false && !/ca[ií]da/i.test(String(tipo));
          }
        });
        Object.keys(conocidas).forEach(function(k){evaluadas++;if(conocidas[k])limpias++;});
      });
      var porcentaje=evaluadas?limpias*100/evaluadas:null;
      var nivel=evaluadas>=400&&porcentaje>=90?"Leyenda":evaluadas>=150&&porcentaje>=85?"Factory":evaluadas>=50&&porcentaje>=80?"Amateur":"Rookie";
      var rng=nivel==="Leyenda"?"LEYENDA MX":nivel.toUpperCase();
      var siguiente=nivel==="Leyenda"?0:nivel==="Factory"?400:nivel==="Amateur"?150:50;
      var objetivo=nivel==="Factory"?90:nivel==="Amateur"?85:80;
      var progreso=siguiente?Math.min(evaluadas/siguiente,porcentaje===null?0:porcentaje/objetivo)*100:100;
      ["badgeRango", "badgeRangoDir"].forEach(function(id){
        var el=document.getElementById(id);
        if(el)el.textContent=id==="badgeRango"&&el.classList&&el.classList.contains("piloto-rango-badge")?nivel:rng;
      });
      return {tot:tot,rng:rng,nivel:nivel,evaluadas:evaluadas,limpias:limpias,porcentaje:porcentaje,siguiente:siguiente,objetivo:objetivo,progreso:progreso};
    },
    pintarGaraje: function() {
      var s = document.getElementById("selMotoGar"); if (!s) return;
      s.innerHTML = indicesVehiculosCategoria().map(function(i){var m=_s.motos[i];return '<option value="' + i + '"' + (i === _s.idx ? ' selected' : '') + '>' + esc(m.modelo) + ' (#' + esc(m.dorsal || '--') + ')</option>'; }).join("");
      var m = migrarReglajesLosi(_s.motos[_s.idx] || _s.motos[0]), st = m.setup;
      prepararFichaActiva(m);
      var clonar = document.getElementById("selClonarSetup");
      if (clonar) clonar.innerHTML = indicesVehiculosCategoria(m.disc).map(function(i){var b=_s.motos[i];return i === _s.idx ? "" : '<option value="' + i + '">' + esc(b.modelo || "Vehículo") + ' (#' + esc(b.dorsal || "--") + ')</option>'; }).join("");
      var grupoClonar=document.querySelector(".garaje-clonar");
      if(grupoClonar && _s.cfg.galeriaUnificada)grupoClonar.hidden=indicesVehiculosCategoria(m.disc).length<2;
      var selectorMoto=document.getElementById("selMotoGar");
      if(selectorMoto && _s.cfg.galeriaUnificada)selectorMoto.hidden=indicesVehiculosCategoria(m.disc).length<2;
      if (!Array.isArray(m.fotos)) m.fotos = ["", "", "", ""];
      var gn = document.getElementById("gNomPil"); if (gn) gn.value = _s.cfg.getNom();
      mxFichaPintar(m);
      var disciplina=document.getElementById("gDisc");
      if(disciplina)disciplina.disabled=true;
      var selectorCategoriaDir=document.getElementById("categoriaGarajeDir");
      if(selectorCategoriaDir)selectorCategoriaDir.value=m.disc;
      actualizarPropulsionGar();
      if (_s.cfg.ingeniero) mxIngeniero.previsualizar();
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
      pintarMantenimiento(m);
      if(_wizardGaraje && _wizardGaraje.moto===m)actualizarResumenWizardGaraje();
    },
    registrarUsoMantenimiento: function(id, vueltas) {
      var m=_s.motos[_s.idx], cuenta=Number(vueltas);
      if (!m || !id || !Number.isInteger(cuenta) || cuenta<0) return;
      var copia=JSON.stringify(m.mantenimiento || null), datos=mantenimientoMoto(m), anterior=datos.sesiones[id];
      if (anterior === undefined) datos.sesiones[id]=cuenta;
      else if (cuenta>anterior) { datos.total=(Number(datos.total)||0)+cuenta-anterior;datos.sesiones[id]=cuenta; }
      else return;
      if (!saveMotos()) { m.mantenimiento=JSON.parse(copia); throw new Error("No se pudo guardar el uso de mantenimiento."); }
      if(m===_s.motos[_s.idx])actualizarResumenMantenimiento(m);
    },
    registrarCaidasMantenimiento: function(id, caidas) {
      var cuenta=Number(caidas), m=_s.motos[_s.idx];
      if(!m || !id || !Number.isInteger(cuenta) || cuenta<0)return;
      var copia=JSON.stringify(m.mantenimiento||null), datos=mantenimientoMoto(m);
      if(!datos.caidasSesiones)datos.caidasSesiones={};
      if(!Object.prototype.hasOwnProperty.call(datos.caidasSesiones,id)) {
        datos.caidasSesiones[id]=cuenta;
        if(!saveMotos()){m.mantenimiento=JSON.parse(copia);throw new Error("No se pudo guardar la sesión de mantenimiento.");}
        return;
      }
      var anterior=Number(datos.caidasSesiones[id])||0;
      if(cuenta<=anterior)return;
      datos.caidas=(Number(datos.caidas)||0)+cuenta-anterior;datos.caidasSesiones[id]=cuenta;
      if(!saveMotos()){m.mantenimiento=JSON.parse(copia);throw new Error("No se pudieron guardar las caídas de mantenimiento.");}
      if(m===_s.motos[_s.idx])actualizarResumenMantenimiento(m);
    },
    revisarMantenimiento: function(id, nota) {
      var m=_s.motos[_s.idx];
      if (!m || (id!=="todos" && !componentesMantenimiento[id])) throw new Error("Componente de mantenimiento no disponible.");
      var copia=JSON.stringify(m.mantenimiento || null), datos=mantenimientoMoto(m), ahora=Date.now();
      var ids=id==="todos"?Object.keys(componentesMantenimiento):[id];
      ids.forEach(function(clave){
        var input=document.getElementById("notaMantenimiento_"+clave);
        var texto=String(nota!==undefined?nota:(input?input.value:"")).trim().slice(0,120);
        if (id==="todos" && !texto && datos.componentes[clave]) texto=datos.componentes[clave].nota || "";
        datos.componentes[clave]={desde:Number(datos.total)||0,fecha:ahora,nota:texto};
      });
      if (!saveMotos()) { m.mantenimiento=JSON.parse(copia); throw new Error("No se pudo guardar la revisión."); }
      pintarMantenimiento(m);
      return true;
    },
    cambiarMoto: function(ix, deferSync) {
      var indice=Number(ix) || 0;
      var destino=_s.motos[indice], anterior=_s.motos[_s.idx];
      if(!destino)return;
      var cambiaCategoria=anterior && destino.disc!==anterior.disc;
      if(cambiaCategoria && _s.cfg.puedeCambiarCategoria && !_s.cfg.puedeCambiarCategoria()){
        alert("Detén la sesión antes de cambiar de categoría.");this.pintarGaraje();return;
      }
      if (indice !== _s.idx) {
        _fotoCarrusel=null;
      }
      _s.idx=indice;
      if(typeof modoRally!=="undefined")modoRally=destino.disc==="RALLY";
      if(typeof modoPistaDemo!=="undefined")modoPistaDemo=destino.disc==="PISTA_1_5";
      if(cambiaCategoria && !_s.cfg.demo){
        cargarHistorialActual();
        localStorage.setItem("mxp_categoria_"+_s.cfg.uid,mxCategoriaId(destino.disc));
        if(!deferSync)cargarCategoriasNube();
      }
      this.pintarGaraje();
      if(!deferSync)this.subirNube();
    },
    cambiarCategoria: function(disc) {
      disc=mxCategoriaDisc(disc);
      if(!Object.prototype.hasOwnProperty.call(modelosCategoria,disc))throw new Error("Categoría no válida.");
      if(_s.cfg.puedeCambiarCategoria && !_s.cfg.puedeCambiarCategoria()){
        alert("Detén la sesión antes de cambiar de categoría.");
        var selector=document.getElementById("categoriaDemo") || document.getElementById("categoriaGarajeDir");
        if(selector)selector.value=_s.motos[_s.idx].disc;
        return;
      }
      var indice=_s.motos.findIndex(function(m){return m.disc===disc;});
      if(indice<0) {
        _s.motos.push(migrarReglajesLosi({modelo:modelosCategoria[disc],dorsal:_s.cfg.demo?"99":"1",disc:disc,colores:[],fotos:["","","",""],vtas:0,setup:{ficha:{chasis:modelosCategoria[disc],terreno:terrenoCategoria[disc]}}}));
        if(!saveMotos()){_s.motos.pop();return;}
        indice=_s.motos.length-1;
      }
      if(_s.cfg.demo && disc==="RALLY" && !mxDemo.setups)mxDemo.setups={
        tierra:{version:2,ficha:{terreno:"Tierra",diferencialDel:"5000 cSt",diferencialCentral:"7000 cSt",diferencialTras:"3000 cSt",neumaticos:"Tierra"}},
        asfalto:{version:2,ficha:{terreno:"Asfalto",diferencialDel:"7000 cSt",diferencialCentral:"10000 cSt",diferencialTras:"5000 cSt",neumaticos:"Asfalto"}}
      };
      this.cambiarMoto(indice);
    },
    cambiarModelo3D: function(valor) {
      var moto=_s.motos[_s.idx];
      if(!moto || (typeof modoRally!=="undefined" && modoRally) ||
        (valor && !modelosCarrusel3D(moto).some(function(item){return item.url===valor;}))) {
        console.error("Modelo 3D no disponible:",valor);
        pintarSelectorModelo3D();
        return;
      }
      var anterior=moto.modelo3d;
      if(valor)moto.modelo3d=valor;else delete moto.modelo3d;
      if(!saveMotos()){if(anterior===undefined)delete moto.modelo3d;else moto.modelo3d=anterior;pintarSelectorModelo3D();return;}
      if(_s.cfg.onGarageChange)_s.cfg.onGarageChange();
      pintarSelectorModelo3D();
    },
    avanzarModelo3D: function(direccion) {
      var moto=_s.motos[_s.idx];
      if(!moto || (direccion!==1 && direccion!==-1) || (typeof modoRally!=="undefined" && modoRally))return;
      var lista=modelosCarrusel3D(moto), actual=mxModelos.seleccion(moto);
      if(lista.length<2)return;
      var indice=lista.findIndex(function(item){return item.url===actual;});
      var siguiente=indice<0?(direccion>0?0:lista.length-1):(indice+direccion+lista.length)%lista.length;
      this.cambiarModelo3D(lista[siguiente].url);
      var boton=document.getElementById(direccion>0?"modelo3DSiguiente":"modelo3DAnterior");
      if(boton)boton.focus();
    },
    cambiarPintura3D: function(color) {
      if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error("Color 3D no válido.");
      var moto = _s.motos[_s.idx], anterior = moto.color3d;
      moto.color3d = color.toLowerCase();
      if (!saveMotos()) { moto.color3d = anterior; return false; }
      if (_s.cfg.onGarageChange) _s.cfg.onGarageChange();
      if (_timerPintura3D) clearTimeout(_timerPintura3D);
      if(_wizardGaraje && _wizardGaraje.moto===moto && !_wizardGaraje.confirmado)return true;
      _timerPintura3D = setTimeout(function(){
        _timerPintura3D = null;
        if (_s.motos[_s.idx] === moto) mxGar.subirNube();
      }, 500);
      return true;
    },
    nuevaMoto: function(modelo,dorsal,categoria) {
      if(!arguments.length && _s.cfg.galeriaUnificada)return this.abrirWizardMoto();
      if(!arguments.length) {
        var discActual=(_s.motos[_s.idx]||{}).disc||"MX";
        var modeloNuevo=prompt("Modelo del vehículo:",modelosCategoria[discActual]||"Losi Promoto-MX");
        if(!modeloNuevo)return false;
        var dorsalNuevo=prompt("Numero de dorsal:","46")||"1";
        _s.motos.push(migrarReglajesLosi({modelo:modeloNuevo.trim(),dorsal:dorsalNuevo.trim(),disc:discActual,colores:[],fotos:["","","",""],vtas:0,setup:{}}));
        _s.idx=_s.motos.length-1;
        this.pintarGaraje();
        return this.guardarMoto();
      }
      var disc=mxCategoriaDisc(categoria||(_s.motos[_s.idx]||{}).disc||"MX"), mod=String(modelo||"").trim(), dor=String(dorsal||"1").trim()||"1";
      if(!Object.prototype.hasOwnProperty.call(modelosCategoria,disc)||!mod)return false;
      if(disc!==(_s.motos[_s.idx]||{}).disc && _s.cfg.puedeCambiarCategoria && !_s.cfg.puedeCambiarCategoria())return false;
      var moto=migrarReglajesLosi({modelo:mod,dorsal:dor,disc:disc,colores:[],fotos:["","","",""],vtas:0,setup:{ficha:{chasis:mod,terreno:terrenoCategoria[disc]}}});
      _s.motos.push(moto);
      var indice=_s.motos.length-1;
      if(!saveMotos()){_s.motos.pop();return false;}
      this.cambiarMoto(indice,!!_s.cfg.galeriaUnificada);
      if(!_s.cfg.galeriaUnificada)encolarCategoriaNube(moto);
      return true;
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
      if(_s.motos[Number(ix)].disc!==_s.motos[_s.idx].disc){alert("Solo se pueden clonar reglajes de la misma categoría.");return;}
      if (!confirm("Se sustituirán los reglajes del vehículo activo; los cambios sin guardar se perderán. ¿Continuar?")) return;
      var destino = _s.motos[_s.idx], origen = migrarReglajesLosi(_s.motos[Number(ix)]), setup = destino.setup, disc = destino.disc;
      destino.setup = JSON.parse(JSON.stringify(origen.setup)); destino.disc = origen.disc || "MX";
      if (!saveMotos()) { destino.setup = setup; destino.disc = disc; return; }
      this.pintarGaraje(); this.subirNube();
      alert("Setup clonado y guardado en este móvil.");
    },
    guardarMoto: function() {
      var ficha = mxFichaLeer(); if (!ficha) return false;
      if (_timerBorradorSetup) clearTimeout(_timerBorradorSetup);
      _timerBorradorSetup = null;
      var setupAbierto = document.querySelector(".garaje-setup");
      var conservarSetupAbierto = !!(setupAbierto && setupAbierto.open);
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
      this.pintarGaraje();
      var setupActualizado = document.querySelector(".garaje-setup");
      if (conservarSetupAbierto && setupActualizado) setupActualizado.open = true;
      this.subirNube();
      alert(_s.cfg.demo?"Moto y reglajes guardados en memoria para esta demostración.":"Moto y reglajes guardados en este móvil. Comprueba el estado de sincronización con el circuito.");
      return true;
    },
    subirNube: function() {
      var m = migrarReglajesLosi(_s.motos[_s.idx] || _s.motos[0]), secuencia = ++_syncSetup, estado = document.getElementById("gEstadoSetup");
      if(_s.cfg.demo) {
        _estadoSetup="Reglajes de demostración guardados solo en memoria; se perderán al salir.";
        if(estado)estado.textContent=_estadoSetup;
        return;
      }
      encolarCategoriaNube(m);
      var datos = { modelo: m.modelo, dorsal: this.getDorsal(), disc: m.disc || "MX", motoId: m.podioMotoId || null, colores: m.colores || [], color3d: colorMoto3D(m), setupTxt: setupTxt(m).slice(0, 290), setup: mxFichaPublica(m.setup,m.disc), ts: ahoraSrv() };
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
          method: "PATCH", body: JSON.stringify({ nombre: _s.cfg.getNom(), dorsal: datos.dorsal })
        }).catch(function(){});
      }
    },
    publicarFotoPodio: function() {
      var m = _s.motos[_s.idx], foto = m && Array.isArray(m.fotos) && m.fotos.slice(0, 3).find(Boolean);
      if (!mxFotoDataValida(foto)) { alert("Haz primero una foto lateral o frontal de este vehículo en el garaje."); return; }
      if (!confirm("¿Autorizas publicar esta foto de tu moto para los podios del circuito? Será visible para otros usuarios.")) return;
      if (!m.podioMotoId) {
        var bytes = new Uint8Array(16);
        if (!window.crypto || !window.crypto.getRandomValues) { alert("Este navegador no permite identificar el vehículo de forma segura."); return; }
        window.crypto.getRandomValues(bytes);
        m.podioMotoId = Array.prototype.map.call(bytes, function(x){ return ("0" + x.toString(16)).slice(-2); }).join("");
        if (!saveMotos()) return;
      }
      var publicar = document.getElementById("btnFotoPodio"), retirar = document.getElementById("btnRetirarFotoPodio"), estado = document.getElementById("estadoFotoPodio");
      publicar.disabled = retirar.disabled = true; estado.textContent = "Preparando foto...";
      var img = new Image();
      img.onload = function() {
        try {
          if (_s.motos[_s.idx] !== m) throw new Error("El vehículo activo ha cambiado; vuelve a autorizar su foto.");
          var datos = { motoId:m.podioMotoId, img:mxFotoFirebase(img,img.naturalWidth,img.naturalHeight), autorizada:true, ts:ahoraSrv() };
          fetch(_s.cfg.fbCirc + "/garaje/" + encodeURIComponent(_s.cfg.uid) + ".json", { method:"PATCH", body:JSON.stringify({ motoId:m.podioMotoId }) }).then(function(r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            if (_s.motos[_s.idx] !== m) throw new Error("El vehículo activo ha cambiado; vuelve a autorizar su foto.");
            return fetch(FB_ROOT + "/fotos_podio/" + encodeURIComponent(_s.cfg.circId) + "/" + encodeURIComponent(_s.cfg.uid) + ".json", { method:"PUT", body:JSON.stringify(datos) });
          }).then(function(r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            estado.textContent = "Foto autorizada y publicada para este vehículo.";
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
      _seleccionFoto = { moto:_s.motos[_s.idx], slot:slot, original:_s.motos[_s.idx].fotos[slot] };
      var input = document.getElementById("fotoCamaraNativa"); input.value = ""; input.click();
    },
    abrirGaleriaFoto: function(slot) {
      _seleccionFoto = { moto:_s.motos[_s.idx], slot:slot, original:_s.motos[_s.idx].fotos[slot] };
      var input = document.getElementById("fotoGaleria"); input.value = ""; input.click();
    },
    recibirFoto: function(input) {
      var seleccion = _seleccionFoto, archivo = input.files && input.files[0], estado = document.getElementById("estadoFotosGar");
      _seleccionFoto = null; input.value = "";
      if (!archivo || !seleccion) return;
      if (!/^image\/(?:jpeg|jpg|png|webp|gif|bmp|avif|heic|heif)$/i.test(archivo.type)) {
        estado.textContent = "Formato no compatible. Selecciona una foto compatible con tu navegador.";
        var estadoWizard=document.getElementById("garajeWizardEstado");if(estadoWizard)estadoWizard.textContent=estado.textContent;
        return;
      }
      estado.textContent = "Preparando foto original…";
      var lector = new FileReader();
      lector.onerror = function() {
        estado.textContent = "No se pudo leer la foto. Vuelve a intentarlo.";
        var estadoWizard=document.getElementById("garajeWizardEstado");if(estadoWizard)estadoWizard.textContent=estado.textContent;
      };
      lector.onload = function() {
        var foto = lector.result, img = new Image();
        img.onerror = function(){
          estado.textContent = "No se pudo abrir la imagen seleccionada.";
          var estadoWizard=document.getElementById("garajeWizardEstado");if(estadoWizard)estadoWizard.textContent=estado.textContent;
        };
        img.onload = function() {
          var m = seleccion.moto, slot = seleccion.slot;
          if (_s.motos[_s.idx] !== m || m.fotos[slot] !== seleccion.original) {
            estado.textContent = "La moto o la foto cambió; vuelve a seleccionar la imagen.";
            var estadoWizard=document.getElementById("garajeWizardEstado");if(estadoWizard)estadoWizard.textContent=estado.textContent;
            return;
          }
          if (!Array.isArray(m.fotos)) m.fotos = ["", "", "", ""];
          if (!Array.isArray(m.fotosRecortadas)) m.fotosRecortadas = ["", "", "", ""];
          var anterior = m.fotos[slot], recorteAnterior = m.fotosRecortadas[slot], preferida = m.fotoShowroomSlot;
          try { m.fotos[slot] = mxOptimizarFoto(img, img.naturalWidth, img.naturalHeight); }
          catch (err) { console.error("No se pudo preparar la foto:", err); estado.textContent = "No se pudo preparar la foto: " + err.message; return; }
          m.fotosRecortadas[slot] = ""; m.fotoShowroomSlot = slot;
          if (!saveMotos()) {
            m.fotos[slot] = anterior; m.fotosRecortadas[slot] = recorteAnterior; m.fotoShowroomSlot = preferida;
            estado.textContent = "No se pudo guardar la foto en el navegador.";
            var estadoWizard=document.getElementById("garajeWizardEstado");if(estadoWizard)estadoWizard.textContent=estado.textContent;
            return;
          }
          pintarFotos(); estado.textContent = "Foto original guardada. Puedes quitar el fondo con IA o retocarla.";
          if(_wizardGaraje && _wizardGaraje.moto===m && _wizardGaraje.slot===slot)procesarFotoWizardGaraje(slot);
        };
        img.src = foto;
      };
      lector.readAsDataURL(archivo);
    },
    quitarFondoIA: function(slot) {
      var m = _s.motos[_s.idx], foto = m && m.fotos && m.fotos[slot], estado = document.getElementById("estadoFotosGar");
      if (!foto) { estado.textContent = "Selecciona primero una foto."; return Promise.resolve(false); }
      if (_tareaIA) { estado.textContent = "Ya hay un recorte IA en curso. Espera a que termine."; return Promise.resolve(false); }
      var tarea = _tareaIA = {moto:m,slot:slot,original:foto,recorte:m.fotosRecortadas && m.fotosRecortadas[slot]};
      estado.textContent = "Recortando moto y piloto con IA (puede tardar unos segundos la primera vez)...";
      return Promise.all([mxCargarModeloFoto(), fetch(foto).then(function(r){ if (!r.ok) throw new Error("No se pudo leer la foto original."); return r.blob(); })])
        .then(function(resultados) {
          return resultados[0].removeBackground(resultados[1], {model:"isnet",output:{format:"image/png",quality:0.95},progress:function(key,actual,total) {
            if (_tareaIA === tarea && total > 0) {
              estado.textContent = "Recortando moto y piloto con IA (puede tardar unos segundos la primera vez)... " + Math.floor(actual*100/total) + "%";
              var progresoWizard=document.getElementById("garajeWizardEstado");
              if(_wizardGaraje && _wizardGaraje.moto===m && progresoWizard)progresoWizard.textContent=estado.textContent;
            }
          }});
        }).then(function(blob) {
          return new Promise(function(resolve,reject) {
            var url = URL.createObjectURL(blob), img = new Image();
            img.onload = function(){ URL.revokeObjectURL(url); resolve(img); };
            img.onerror = function(){ URL.revokeObjectURL(url); reject(new Error("No se pudo abrir el resultado de IA.")); };
            img.src = url;
          });
        }).then(function(img) {
          if (_s.motos[_s.idx] !== m || m.fotos[slot] !== foto || (m.fotosRecortadas && m.fotosRecortadas[slot]) !== tarea.recorte) throw new Error("La moto o la foto cambió durante el recorte; vuelve a intentarlo.");
          var cv = document.createElement("canvas"); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
          cv.getContext("2d").drawImage(img,0,0);
          var resultado = mxAcabadoFoto(cv,false);
          if (!Array.isArray(m.fotosRecortadas)) m.fotosRecortadas = ["", "", "", ""];
          var anterior = m.fotosRecortadas[slot], preferida = m.fotoShowroomSlot;
          m.fotosRecortadas[slot] = resultado; m.fotoShowroomSlot = slot;
          if (!saveMotos()) { m.fotosRecortadas[slot] = anterior; m.fotoShowroomSlot = preferida; estado.textContent = "No se pudo guardar el recorte en el navegador."; return false; }
          pintarFotos(); estado.textContent = "Recorte guardado. Revisa moto y piloto y retoca si es necesario.";
          return true;
        }).catch(function(err) {
          console.error("No se pudo quitar el fondo con IA:",err);
          estado.textContent = "No se pudo quitar el fondo con IA: " + err.message + ". Comprueba la conexión y vuelve a intentarlo.";
          return false;
        }).finally(function(){ if (_tareaIA === tarea) _tareaIA = null; });
    },
    descargarFoto: function(slot) {
      var m=_s.motos[_s.idx], recorte=m && m.fotosRecortadas && m.fotosRecortadas[slot], estado=document.getElementById("estadoFotosGar");
      if(!recorte){estado.textContent="Aplica Fondo IA o guarda un recorte antes de descargar esta foto.";return;}
      var img=new Image();
      img.onload=function(){
        try {
          var cv=document.createElement("canvas"); cv.width=img.naturalWidth; cv.height=img.naturalHeight;
          cv.getContext("2d").drawImage(img,0,0);
          var png=cv.toDataURL("image/png");
          if(png.indexOf("data:image/png;base64,")!==0)throw new Error("El navegador no pudo crear el PNG.");
          var enlace=document.createElement("a"); enlace.href=png; enlace.download="moto-"+(slot+1)+".png";
          document.body.appendChild(enlace); enlace.click(); enlace.remove();
          estado.textContent="Descarga PNG iniciada.";
        } catch(err) { console.error("No se pudo descargar la foto:",err); estado.textContent="No se pudo descargar la foto: "+err.message; }
      };
      img.onerror=function(){estado.textContent="No se pudo abrir el recorte para descargarlo.";};
      img.src=recorte;
    },
    quitarCaballete: function(slot) {
      var m=_s.motos[_s.idx];
      if(!m || !m.fotosRecortadas || !m.fotosRecortadas[slot]) {
        document.getElementById("estadoFotosGar").textContent="Aplica Fondo IA antes de quitar el caballete.";
        return;
      }
      this.abrirEditorFoto(slot,true);
    },
    abrirEditorFoto: function(slot, quitarCaballete) {
      var m = _s.motos[_s.idx], foto = m && Array.isArray(m.fotos) && m.fotos[slot];
      if (!foto) { alert("Primero selecciona una foto."); return; }
      if (!mxFotoDataValida(foto)) { alert("La foto guardada no tiene un formato local válido."); return; }
      var recorte = Array.isArray(m.fotosRecortadas) ? m.fotosRecortadas[slot] : undefined;
      var edicion = _edicionFoto = { moto:m, slot:slot, original:foto, recorte:recorte, undo:[], listo:false, operacion:"borrar" };
      document.getElementById("modalRecorteFoto").style.display = "flex";
      document.getElementById("estadoRecorteFoto").textContent = "Preparando foto...";
      var img = new Image();
      img.onload = function() {
        if (_edicionFoto !== edicion) return;
        var cv = document.getElementById("canvasRecorteFoto"), cx = cv.getContext("2d", { willReadFrequently:true });
        var escala = Math.min(1,1900/Math.max(img.naturalWidth,img.naturalHeight));
        cv.width = Math.max(1,Math.round(img.naturalWidth*escala)); cv.height = Math.max(1,Math.round(img.naturalHeight*escala));
        cx.drawImage(img, 0, 0, cv.width, cv.height);
        if (quitarCaballete) edicion.fuenteRestauracion = img;
        edicion.fuenteOriginal = new Image();
        edicion.fuenteOriginal.onload = function() {
          if (_edicionFoto !== edicion) return;
          edicion.listo = true;
          if (quitarCaballete) mxGar._quitarCaballeteEditor();
          else document.getElementById("estadoRecorteFoto").textContent = recorte ? "Editando el recorte guardado. Restaurar usa la foto original como fuente." : "Editando la foto original; aplica IA primero para eliminar el fondo.";
        };
        edicion.fuenteOriginal.onerror = function() { if (_edicionFoto === edicion) document.getElementById("estadoRecorteFoto").textContent = "La foto original no está disponible para restaurar el pincel."; };
        edicion.fuenteOriginal.src = foto;
      };
      img.onerror = function() { if (_edicionFoto === edicion) document.getElementById("estadoRecorteFoto").textContent = "No se pudo abrir la foto. Cancela y vuelve a intentarlo."; };
      img.src = recorte || foto;
    },
    _quitarCaballeteEditor: function() {
      var edicion=_edicionFoto, estado=document.getElementById("estadoRecorteFoto");
      if(!edicion || !edicion.listo || edicion.trazo!=null) return;
      var cv=document.getElementById("canvasRecorteFoto"), cx=cv.getContext("2d",{willReadFrequently:true});
      var imagen=cx.getImageData(0,0,cv.width,cv.height), datos=imagen.data;
      var minX=cv.width,maxX=-1,minY=cv.height,maxY=-1;
      for(var y=0;y<cv.height;y++)for(var x=0;x<cv.width;x++){
        if(datos[(y*cv.width+x)*4+3]>200){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
      }
      if(maxX<0){estado.textContent="No se encontró una silueta visible para quitar el caballete.";return;}
      var w=maxX-minX+1,h=maxY-minY+1;
      edicion.undo.push(imagen);
      if(edicion.undo.length>3)edicion.undo.shift();
      cx.clearRect(minX+w*0.36,minY+h*0.80,w*0.28,h*0.20);
      estado.textContent="Zona inferior central borrada de forma aproximada. Revisa con el pincel o deshaz antes de aplicar; Restaurar usa el recorte anterior.";
    },
    iniciarTrazoFoto: function(ev) {
      if (!_edicionFoto || !_edicionFoto.listo || _edicionFoto.trazo != null) return;
      ev.preventDefault();
      var cv = document.getElementById("canvasRecorteFoto"), cx = cv.getContext("2d", {willReadFrequently:true});
      _edicionFoto.undo.push(cx.getImageData(0,0,cv.width,cv.height));
      if (_edicionFoto.undo.length > 3) _edicionFoto.undo.shift();
      _edicionFoto.trazo = ev.pointerId;
      _edicionFoto.trazoOperacion = _edicionFoto.operacion;
      if (cv.setPointerCapture) cv.setPointerCapture(ev.pointerId);
      var rect = cv.getBoundingClientRect(), x = (ev.clientX-rect.left)*cv.width/rect.width, y = (ev.clientY-rect.top)*cv.height/rect.height;
      var radio = Number(document.getElementById("pincelFoto").value)*cv.width/rect.width/2;
      if (_edicionFoto.trazoOperacion === "restaurar") {
        this._restaurarPincelFoto(cx,cv,x,y,radio);
        return;
      }
      cx.save(); cx.globalCompositeOperation = "destination-out"; cx.lineCap = "round"; cx.lineJoin = "round"; cx.lineWidth = radio*2;
      cx.beginPath(); cx.arc(x,y,radio,0,Math.PI*2); cx.fill(); cx.beginPath(); cx.moveTo(x,y);
    },
    _restaurarPincelFoto: function(cx,cv,x,y,radio) {
      if (!_edicionFoto || !_edicionFoto.fuenteOriginal) return;
      cx.save();cx.beginPath();cx.arc(x,y,radio,0,Math.PI*2);cx.clip();
      cx.drawImage(_edicionFoto.fuenteRestauracion || _edicionFoto.fuenteOriginal,0,0,cv.width,cv.height);cx.restore();
    },
    operacionPincelFoto: function(operacion) {
      if(operacion!=="borrar"&&operacion!=="restaurar")throw new Error("Operación de pincel no válida.");
      if(_edicionFoto)_edicionFoto.operacion=operacion;
      var estado=document.getElementById("estadoRecorteFoto");
      if(estado)estado.textContent=operacion==="restaurar"?"Pincel de restauración activo.":"Pincel de borrado activo.";
    },
    moverTrazoFoto: function(ev) {
      if (!_edicionFoto || _edicionFoto.trazo !== ev.pointerId) return;
      ev.preventDefault();
      var cv = document.getElementById("canvasRecorteFoto"), rect = cv.getBoundingClientRect(), cx = cv.getContext("2d");
      var x=(ev.clientX-rect.left)*cv.width/rect.width,y=(ev.clientY-rect.top)*cv.height/rect.height;
      if(_edicionFoto.trazoOperacion==="restaurar")this._restaurarPincelFoto(cx,cv,x,y,Number(document.getElementById("pincelFoto").value)*cv.width/rect.width/2);
      else {cx.lineTo(x,y);cx.stroke();}
    },
    terminarTrazoFoto: function(ev) {
      if (!_edicionFoto || _edicionFoto.trazo !== ev.pointerId) return;
      if(_edicionFoto.trazoOperacion==="borrar")document.getElementById("canvasRecorteFoto").getContext("2d").restore();
      _edicionFoto.trazo = null;_edicionFoto.trazoOperacion=null;
    },
    deshacerRecorteFoto: function() {
      if (_edicionFoto && _edicionFoto.undo.length && _edicionFoto.trazo == null) document.getElementById("canvasRecorteFoto").getContext("2d").putImageData(_edicionFoto.undo.pop(),0,0);
    },
    guardarRecorteFoto: function() {
      var edicion = _edicionFoto, estado = document.getElementById("estadoRecorteFoto");
      if (!edicion || !edicion.listo || edicion.trazo != null) { estado.textContent = "Termina el trazo antes de aplicar el recorte."; return; }
      if (_s.motos[_s.idx] !== edicion.moto || edicion.moto.fotos[edicion.slot] !== edicion.original || (edicion.moto.fotosRecortadas && edicion.moto.fotosRecortadas[edicion.slot]) !== edicion.recorte) {
        estado.textContent = "La moto o la foto ha cambiado; vuelve a abrir el recorte."; return;
      }
      if (!Array.isArray(edicion.moto.fotosRecortadas)) edicion.moto.fotosRecortadas = ["", "", "", ""];
      var anterior = edicion.moto.fotosRecortadas[edicion.slot], preferidaAnterior = edicion.moto.fotoShowroomSlot;
      try { edicion.moto.fotosRecortadas[edicion.slot] = mxAcabadoFoto(document.getElementById("canvasRecorteFoto"), !edicion.recorte); }
      catch (err) { estado.textContent = "No se pudo crear el recorte: " + err.message; return; }
      edicion.moto.fotoShowroomSlot = edicion.slot;
      if (!saveMotos()) { edicion.moto.fotosRecortadas[edicion.slot] = anterior; edicion.moto.fotoShowroomSlot = preferidaAnterior; return; }
      this.cerrarRecorteFoto(); pintarFotos();
    },
    restaurarFotoOriginal: function(slot) {
      var m = _s.motos[_s.idx];
      if (!m || !Array.isArray(m.fotosRecortadas) || !m.fotosRecortadas[slot]) return;
      var anterior = m.fotosRecortadas[slot], preferida = m.fotoShowroomSlot;
      m.fotosRecortadas[slot] = ""; m.fotoShowroomSlot = slot;
      if (!saveMotos()) { m.fotosRecortadas[slot] = anterior; m.fotoShowroomSlot = preferida; return; }
      pintarFotos(); document.getElementById("estadoFotosGar").textContent = "Foto original restaurada.";
    },
    cerrarRecorteFoto: function() {
      _edicionFoto = null;
      var modal = document.getElementById("modalRecorteFoto"); if (modal) modal.style.display = "none";
    },
    borrarFoto: function(slot) {
      var m = _s.motos[_s.idx]; if (!Array.isArray(m.fotos)) return;
      if(!m.fotos[slot]||!confirm("¿Eliminar esta foto de la galería?"))return;
      var anterior = m.fotos[slot], recorteAnterior = Array.isArray(m.fotosRecortadas) ? m.fotosRecortadas[slot] : "";
      m.fotos[slot] = ""; if (Array.isArray(m.fotosRecortadas)) m.fotosRecortadas[slot] = "";
      if (!saveMotos()) { m.fotos[slot] = anterior; if (Array.isArray(m.fotosRecortadas)) m.fotosRecortadas[slot] = recorteAnterior; return; }
      pintarFotos();document.getElementById("estadoFotosGar").textContent="Foto eliminada.";
    },
    cerrarCamaras: function() {
      _seleccionFoto = null;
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
      Promise.resolve(foto ? mxFotoPaddock(foto) : "").then(function(fotoPublica) {
        return fbJson(FB_ROOT + "/paddock/" + pid + ".json", {
          method: "PATCH",
          body: JSON.stringify({ modelo: (m.modelo || "Losi Promoto-MX").slice(0, 60), dorsal: m.dorsal || "1", piloto: _s.cfg.getNom(), circuito: _s.cfg.circNom, disc: m.disc || "MX", colores: m.colores || [], mvp: rng, vtas:Number(m.vtas) || 0, mejorMs:_s.hist.reduce(function(mejor,d){ (Array.isArray(d.vtas) ? d.vtas : []).forEach(function(v){ v=Number(v); if (v>0 && (!mejor || v<mejor)) mejor=v; }); return mejor; },0), setupTxt: setupTxt(m).slice(0, 290), setup: mxFichaPublica(m.setup,m.disc), ts: ahoraSrv() })
        }).then(function() {
          return fetch(FB_ROOT + "/paddock_fotos/" + pid + ".json", { method: "PUT", body: JSON.stringify(fotoPublica ? { img: fotoPublica, ts: ahoraSrv() } : null) }).then(function(r){ if (!r.ok) throw new Error("HTTP " + r.status + " al actualizar la foto"); });
        });
      }).then(function() {
        if (_s.cfg.onSpeak) _s.cfg.onSpeak("Moto publicada en el Paddock Mundial");
        alert("🌍 ¡Moto publicada en el Paddock Mundial ✓!");
      }).catch(function(err){ console.error("Error publicando en Paddock:", err); alert("No se pudo completar la publicación en Paddock: " + err.message + ". Es posible que la ficha se haya publicado sin la foto."); });
    }
  };
})();