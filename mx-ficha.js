function mxImagenFicha(src) {
  return new Promise(function(resolve, reject) {
    var img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = function(){ resolve(img); };
    img.onerror = function(){ reject(new Error("No se pudo cargar una imagen de la ficha.")); };
    img.src = src;
  });
}
function mxFotosFicha(moto) {
  var fotos = Array.isArray(moto.fotos) ? moto.fotos : [], recortes = Array.isArray(moto.fotosRecortadas) ? moto.fotosRecortadas : [];
  var validar = function(x){ return typeof x === "string" && /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(x); };
  var principal = mxFotoHangar(moto), lista = fotos.filter(validar);
  if (!validar(principal)) principal = lista[0] || "";
  var indice = fotos.findIndex(function(f,i){ return validar(f) && (f === principal || recortes[i] === principal); });
  if (indice < 0) indice = fotos.findIndex(validar);
  return { principal:principal, restantes:fotos.filter(function(f,i){ return i !== indice && validar(f); }) };
}
function mxGenerarFichaCanvas(moto, opciones) {
  moto = migrarReglajesLosi(JSON.parse(JSON.stringify(moto)));
  opciones = opciones || {};
  var fotos = mxFotosFicha(moto), fuentes = [fotos.principal || "logo.png"].concat(fotos.restantes);
  return Promise.all([mxImagenFicha("logo.png")].concat(fuentes.map(mxImagenFicha))).then(function(imagenes) {
    var canvas = document.createElement("canvas"); canvas.width = 1080; canvas.height = 1440;
    var cx = canvas.getContext("2d"); if (!cx) throw new Error("El navegador no permite dibujar la ficha.");
    var color = mxColorTv(moto), f = moto.setup.ficha, logo = imagenes[0];
    function panel(x,y,w,h){ cx.fillStyle="rgba(8,28,39,.94)"; cx.fillRect(x,y,w,h); cx.strokeStyle="#2a6070"; cx.lineWidth=2; cx.strokeRect(x,y,w,h); }
    function texto(t,x,y,size,tono,max){ cx.fillStyle=tono || "#edf8fa"; cx.font="bold "+size+"px Arial"; cx.fillText(String(t),x,y,max); }
    function imagen(img,x,y,w,h){ var s=Math.min(w/img.width,h/img.height); cx.drawImage(img,x+(w-img.width*s)/2,y+(h-img.height*s)/2,img.width*s,img.height*s); }
    function dato(key){ var v=f[key]; return v == null || v === "" || v === "Sin especificar" ? "—" : String(v); }
    function dial(x,y,label,value) {
      var n = value === "" || value == null ? NaN : parseFloat(value);
      cx.lineWidth=11; cx.strokeStyle="#20404d"; cx.beginPath(); cx.arc(x,y,44,0,Math.PI*2); cx.stroke();
      if (Number.isFinite(n)) { cx.strokeStyle="#00e5ff"; cx.beginPath(); cx.arc(x,y,44,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.max(0,Math.min(100,n))/100); cx.stroke(); }
      cx.textAlign="center"; texto(Number.isFinite(n) ? n+"%" : "—",x,y+6,21); texto(label,x,y+70,13,"#b7dce3"); cx.textAlign="left";
    }
    function muelle(x,y,value) {
      var v=String(value || "").toLowerCase(); cx.strokeStyle=v.indexOf("duro")>=0?"#ff7584":v.indexOf("medio")>=0?"#d4ff00":"#00e5ff"; cx.lineWidth=3;
      cx.beginPath(); cx.moveTo(x,y); for(var i=0;i<8;i++) cx.lineTo(x+(i%2?0:16),y+5+i*7); cx.lineTo(x+8,y+62); cx.stroke();
    }
    var fondo=cx.createLinearGradient(0,0,1080,1440); fondo.addColorStop(0,"#090c10"); fondo.addColorStop(.5,"#0b2936"); fondo.addColorStop(1,"#070b10"); cx.fillStyle=fondo; cx.fillRect(0,0,1080,1440);
    cx.strokeStyle="rgba(0,229,255,.07)"; cx.lineWidth=1;
    for(var x=0;x<1080;x+=36){ cx.beginPath(); cx.moveTo(x,0); cx.lineTo(x,1440); cx.stroke(); }
    for(var y=0;y<1440;y+=36){ cx.beginPath(); cx.moveTo(0,y); cx.lineTo(1080,y); cx.stroke(); }
    imagen(logo,30,18,126,82); texto("OFFICIAL SETUP SHEET · LOSI PROMOTO",170,48,30,"#fff",860);
    texto((opciones.nombre || moto.piloto || "PILOTO") + " · " + (moto.modelo || "Losi Promoto"),170,79,20,"#d4ff00",800);
    texto((moto.disc || "MX") + "  ·  MEJOR DEL PILOTO: " + (Number(opciones.mejorMs || moto.mejorMs) > 0 ? fmt(Number(opciones.mejorMs || moto.mejorMs)) : "—"),170,106,17,"#b8d7e0",800);
    cx.save(); cx.translate(925,62); cx.transform(1,0,-.18,1,0,0); cx.fillStyle=color.fondo; cx.fillRect(0,0,110,48); cx.restore(); texto("#"+(moto.dorsal || "--"),930,95,28,color.texto,94);
    texto("VALORES DE REFERENCIA · COMPRUEBA TU MOTO Y ESC",32,135,14,"#d4ff00",1000);
    panel(30,150,1020,275);
    cx.strokeStyle=color.fondo; cx.lineWidth=5; cx.beginPath(); cx.ellipse(510,380,320,30,0,0,Math.PI*2); cx.stroke(); cx.lineWidth=2; cx.beginPath(); cx.ellipse(510,380,280,19,0,0,Math.PI*2); cx.stroke();
    imagen(imagenes[1],190,157,640,222);
    (Array.isArray(moto.colores) ? moto.colores.slice(0,6) : []).forEach(function(c,i){ cx.fillStyle=mxColorTv({colores:[c]}).fondo; cx.beginPath(); cx.arc(920,185+i*33,12,0,Math.PI*2); cx.fill(); cx.strokeStyle="#fff"; cx.stroke(); });
    imagenes.slice(2).forEach(function(img,i){ panel(32+i*170,435,160,91); imagen(img,36+i*170,439,152,83); });
    if (imagenes.length<=2) texto("SIN MÁS FOTOS DISPONIBLES",44,482,16,"#9ab4be",500);
    panel(30,538,1020,156); dial(120,600,"MS6X GAIN",f.ganancia); dial(285,600,"FRENO DELANTERO",f.freno); dial(450,600,"FRENO ESC",f.escFreno);
    var punch=/[1-5]/.exec(dato("escPunch")); texto("PUNCH",560,568,15,"#a8edf4");
    for(var k=0;k<5;k++){ cx.fillStyle=punch && k<Number(punch[0])?"#00e676":"#29414b"; cx.fillRect(560+k*31,578,24,18); }
    texto("DRIVE: "+dato("modo"),560,625,17,"#d4ff00",460); texto("BEC: "+dato("escBec"),560,656,17,"#a8edf4",460);
    panel(30,705,1020,148); texto("SUSPENSIONES",45,727,18,"#d4ff00");
    texto("HORQUILLA DELANTERA",45,752,16,"#a8edf4"); muelle(54,760,f.muelleDel); muelle(83,760,f.muelleDelInf);
    texto("Aceite: "+dato("aceiteDel"),120,772,15,"#fff",390); texto("Superior: "+dato("muelleDel"),120,795,15,"#fff",390); texto("Inferior: "+dato("muelleDelInf"),120,818,15,"#fff",390); if (dato("barras") !== "—") texto("Tijas: "+dato("barras"),120,840,15,"#fff",390);
    texto("AMORTIGUADOR TRASERO",555,752,16,"#a8edf4"); muelle(565,765,f.muelleTras); texto("Aceite: "+dato("aceiteTras"),605,775,15,"#fff",415); texto("Muelle: "+dato("muelleTras"),605,800,15,"#fff",415); texto("Precarga: "+dato("precargaTras"),605,825,15,"#fff",415);
    var grupos=mxFichaBloques(moto), filas=Math.ceil(grupos.length/2);
    function lineas(str,ancho) {
      var resultado=[], linea="";
      String(str).split(/\s+/).forEach(function(palabra) {
        while (palabra && cx.measureText(palabra).width > ancho) {
          var corte=1; while(corte<palabra.length && cx.measureText(palabra.slice(0,corte+1)).width<=ancho) corte++;
          if(linea){ resultado.push(linea); linea=""; } resultado.push(palabra.slice(0,corte)); palabra=palabra.slice(corte);
        }
        if (!palabra) return;
        var proxima=linea ? linea+" "+palabra : palabra;
        if (cx.measureText(proxima).width>ancho && linea){ resultado.push(linea); linea=palabra; } else linea=proxima;
      });
      if(linea) resultado.push(linea); return resultado;
    }
    var enGraficos = {ganancia:true,modo:true,freno:true,escPunch:true,escFreno:true,escBec:true,aceiteDel:true,muelleDel:true,muelleDelInf:true,barras:true,aceiteTras:true,muelleTras:true,precargaTras:true};
    var tam=13, preparados, alturas;
    do {
      cx.font=tam+"px Arial";
      preparados=grupos.map(function(g) {
        var lns=[];
        g.campos.filter(function(c){ return !enGraficos[c.key] && c.valor && c.valor !== "No especificado" && c.valor !== "Sin especificar"; })
          .forEach(function(c){ lns=lns.concat(lineas(c.label+": "+c.valor,480)); });
        return lns;
      });
      alturas=Array.from({length:filas},function(_,i){ return Math.max(53, (Math.max(preparados[i*2].length, preparados[i*2+1] ? preparados[i*2+1].length : 0))*(tam+2)+43); });
      if (alturas.reduce(function(a,b){ return a+b; },0)<=510) break;
      tam-=.5;
    } while(tam>=8);
    if (tam<8) throw new Error("La ficha contiene demasiado texto para la imagen. Acorta las notas o los campos de texto y vuelve a intentarlo.");
    var gy=865;
    for (var fila=0; fila<filas; fila++) {
      for (var col=0; col<2 && fila*2+col<grupos.length; col++) {
        var i=fila*2+col, gx=30+col*515, g=grupos[i];
        panel(gx,gy,500,alturas[fila]-8); texto(g.titulo.toUpperCase(),gx+10,gy+19,13,"#a8edf4",480);
        cx.font=tam+"px Arial"; cx.fillStyle="#edf8fa";
        preparados[i].forEach(function(l,n){ cx.fillText(l,gx+10,gy+36+n*(tam+2)); });
      }
      gy+=alturas[fila];
    }
    var vueltas=Number(moto.vtas);
    texto(Number.isFinite(vueltas) && moto.vtas != null ? "USO ORIENTATIVO · CADENA "+vueltas+"/40v · MS6X "+vueltas+"/100v" : "USO ORIENTATIVO: NO DISPONIBLE",30,1397,15,"#a8edf4",1020);
    texto("METROPOLITANO MX · RED OFICIAL MXPRO",30,1425,18,"#d4ff00",1020);
    return canvas;
  });
}
function mxCompartirFichaVisual(moto, opciones) {
  var modal = document.getElementById("mxFichaShare");
  if (!modal) {
    modal=document.createElement("div"); modal.id="mxFichaShare"; modal.className="modal";
    modal.innerHTML='<div class="modal-box setup-share-modal"><b>📲 FICHA DE REGLAJES</b><div class="setup-notice">Elige WhatsApp en el menú de compartir del móvil.</div><img alt="Vista previa de la ficha"><div class="setup-share-status" role="status"></div><button type="button" class="setup-share-button">📲 ENVIAR POR WHATSAPP</button><button type="button" class="setup-share-close">CERRAR</button></div>';
    document.body.appendChild(modal);
  }
  var img=modal.querySelector("img"), estado=modal.querySelector(".setup-share-status"), enviar=modal.querySelector(".setup-share-button"), cerrar=modal.querySelector(".setup-share-close");
  var version = modal.mxFichaVersion = (modal.mxFichaVersion || 0) + 1;
  modal.style.display="flex"; img.removeAttribute("src"); estado.textContent="Preparando ficha…"; enviar.disabled=true;
  cerrar.onclick=function(){ modal.mxFichaVersion++; modal.style.display="none"; };
  mxGenerarFichaCanvas(moto,opciones).then(function(canvas){
    if (modal.mxFichaVersion !== version) return null;
    img.src=canvas.toDataURL("image/png");
    return new Promise(function(resolve,reject){ canvas.toBlob(function(blob){ if(blob) resolve(blob); else reject(new Error("No se pudo crear el archivo PNG.")); },"image/png"); });
  }).then(function(blob){
    if (!blob || modal.mxFichaVersion !== version) return;
    if (typeof File === "undefined" || !navigator.share) throw new Error("Este navegador no permite compartir archivos; abre la app en un móvil compatible mediante HTTPS.");
    var archivo=new File([blob],"ficha-losi.png",{type:"image/png"}), datos={files:[archivo],title:"Setup Losi Promoto - "+((opciones && opciones.nombre) || moto.piloto || moto.modelo || "Piloto")};
    if (navigator.canShare && !navigator.canShare({files:[archivo]})) throw new Error("Este navegador no permite compartir imágenes como archivo.");
    estado.textContent=""; enviar.disabled=false;
    enviar.onclick=function(){ navigator.share(datos).catch(function(err){ if(err.name !== "AbortError") { console.error("No se pudo compartir la ficha:",err); estado.textContent="No se pudo compartir: "+err.message; } }); };
  }).catch(function(err){ console.error("No se pudo preparar la ficha:",err); if (modal.mxFichaVersion === version) estado.textContent=err.message; });
}
