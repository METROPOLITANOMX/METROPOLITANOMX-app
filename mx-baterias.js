var mxBaterias = (function() {
  var clave="", datos=null;
  function guardar() { localStorage.setItem(clave,JSON.stringify(datos)); }
  function activa() { return datos.packs.find(function(p){return p.id===datos.activa;}); }
  function usoValido(uso) {
    return uso && Number.isFinite(uso.ms) && uso.ms>=0 && Number.isInteger(uso.vueltas) && uso.vueltas>=0;
  }
  function iniciar(uid, usoAnterior) {
    clave="mxp_baterias_"+uid;
    var valor=localStorage.getItem(clave);
    if(valor) {
      var guardado=JSON.parse(valor);
      if(!guardado || guardado.version!==1 || !Array.isArray(guardado.packs) || !guardado.packs.length ||
        !guardado.sesiones || !guardado.packs.every(function(p){return p && typeof p.id==="string" && usoValido(p.usoActual) && p.tandas && typeof p.tandas==="object";}) ||
        !guardado.packs.some(function(p){return p.id===guardado.activa;}))throw new Error("Los datos del parque de baterías son inválidos; no se han sobrescrito.");
      datos=guardado;
    } else {
      datos={version:1,activa:"1",packs:[{id:"1",nombre:"LiPo #1",mah:null,destino:"Entreno",
        usoActual:usoValido(usoAnterior)?Object.assign({},usoAnterior):{ms:0,vueltas:0,avisada:false},tandas:{}}],sesiones:{}};
      guardar();
    }
    return Object.assign({},activa().usoActual);
  }
  function guardarUso(uso) {
    if(!usoValido(uso))throw new Error("Contador de batería inválido.");
    var pack=activa(), anterior=pack.usoActual;
    pack.usoActual=Object.assign({},uso);
    try {guardar();} catch(err){pack.usoActual=anterior;throw err;}
  }
  function agregar(nombre, mah, destino) {
    nombre=String(nombre||"").trim().slice(0,40);
    var capacidad=Number(mah);
    if(!nombre || !Number.isInteger(capacidad) || capacidad<1 || capacidad>100000 || ["Carrera","Entreno"].indexOf(destino)<0)
      throw new Error("Indica nombre, capacidad entre 1 y 100000 mAh y uso del pack.");
    var id=String(datos.packs.reduce(function(max,p){return Math.max(max,Number(p.id)||0);},0)+1);
    datos.packs.push({id:id,nombre:nombre,mah:capacidad,destino:destino,usoActual:{ms:0,vueltas:0,avisada:false},tandas:{}});
    try {guardar();} catch(err){datos.packs.pop();throw err;}
    return id;
  }
  function editarActiva(nombre, mah, destino) {
    nombre=String(nombre||"").trim().slice(0,40);
    var capacidad=Number(mah), pack=activa();
    if(!nombre || !Number.isInteger(capacidad) || capacidad<1 || capacidad>100000 || ["Carrera","Entreno"].indexOf(destino)<0)
      throw new Error("Indica nombre, capacidad entre 1 y 100000 mAh y uso del pack.");
    var anterior={nombre:pack.nombre,mah:pack.mah,destino:pack.destino};
    pack.nombre=nombre;pack.mah=capacidad;pack.destino=destino;
    try {guardar();} catch(err){Object.assign(pack,anterior);throw err;}
  }
  function seleccionar(id, sesion, omitirVuelta) {
    var pack=datos.packs.find(function(p){return p.id===String(id);});
    if(!pack)throw new Error("No existe esa batería en el parque.");
    if(pack.id===datos.activa)return Object.assign({},pack.usoActual);
    var anterior=datos.activa, estado=sesion&&datos.sesiones[sesion], anteriorOmitir=estado&&estado.omitir;
    datos.activa=pack.id;
    if(estado && omitirVuelta)estado.omitir=true;
    try {guardar();} catch(err){datos.activa=anterior;if(estado)estado.omitir=anteriorOmitir;throw err;}
    return Object.assign({},pack.usoActual);
  }
  function claveVuelta(v,i) {
    return v && typeof v==="object" && Number(v.ts)>0 ? "t"+Number(v.ts) : "i"+i;
  }
  function observar(id, valores, fecha) {
    if(!id || !Array.isArray(valores))return false;
    var copia=JSON.stringify(datos), sesion=datos.sesiones[id], cambiada=false;
    if(!sesion) {
      sesion={vistos:{},omitir:false};datos.sesiones[id]=sesion;cambiada=true;
      valores.forEach(function(v,i){sesion.vistos[claveVuelta(v,i)]="";});
    }
    valores.forEach(function(v,i){
      var claveV=claveVuelta(v,i), existente=Object.prototype.hasOwnProperty.call(sesion.vistos,claveV);
      if(!existente) {
        sesion.vistos[claveV]=sesion.omitir?"":datos.activa;sesion.omitir=false;cambiada=true;
      }
      var idPack=sesion.vistos[claveV], pack=datos.packs.find(function(p){return p.id===idPack;});
      if(!pack)return;
      var ms=v&&typeof v==="object"?Number(v.ms):Number(v), manual=!!(v&&typeof v==="object"&&(v.manual||v.invalidada));
      var incidente=v&&typeof v==="object"?v.incidente:null;
      var tipo=typeof incidente==="string"?incidente:incidente&&(incidente.tipo||incidente.incidente||incidente.texto)||"";
      var registro={ms:ms,manual:manual,caida:/ca[ií]da/i.test(String(tipo))};
      if(!Number.isFinite(ms)||ms<=0)return;
      if(!pack.tandas[id])pack.tandas[id]={fecha:fecha,vueltas:{}};
      if(JSON.stringify(pack.tandas[id].vueltas[claveV])!==JSON.stringify(registro)) {
        pack.tandas[id].vueltas[claveV]=registro;cambiada=true;
      }
    });
    if(cambiada)try {guardar();} catch(err){datos=JSON.parse(copia);throw err;}
    return cambiada;
  }
  function resumen(pack, fecha) {
    var tandas=0, vueltas=[];
    Object.keys(pack.tandas).forEach(function(id){
      var tanda=pack.tandas[id];
      if(fecha && tanda.fecha!==fecha)return;
      var valores=Object.keys(tanda.vueltas||{}).map(function(k){return tanda.vueltas[k];}).filter(function(v){return v && !v.manual && v.ms>0;});
      if(valores.length){tandas++;vueltas=vueltas.concat(valores);}
    });
    var tiempos=vueltas.map(function(v){return v.ms;}), limpias=vueltas.filter(function(v){return !v.caida;}).length;
    return {tandas:tandas,vueltas:vueltas.length,limpias:limpias,
      mejor:tiempos.length?Math.min.apply(null,tiempos):0,
      rango:tiempos.length>=2?Math.max.apply(null,tiempos)-Math.min.apply(null,tiempos):null};
  }
  function masEstable(fecha) {
    var lista=datos.packs.map(function(p){return {pack:p,resumen:resumen(p,fecha)};})
      .filter(function(x){return x.resumen.rango!==null;})
      .sort(function(a,b){return a.resumen.rango-b.resumen.rango;});
    return lista.length?lista[0]:null;
  }
  return {iniciar:iniciar,guardarUso:guardarUso,agregar:agregar,editarActiva:editarActiva,seleccionar:seleccionar,observar:observar,
    activa:activa,packs:function(){return datos.packs.slice();},resumen:resumen,masEstable:masEstable};
})();
