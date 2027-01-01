"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const {cargarEmailAdminMx}=require("./test-helpers");
function crear(fetch,ahora=1000) {
  const c={fetch,FB_API_KEY:"test",MX_ADMIN_UID:"admin",Date:{now:()=>ahora},Promise,Number,encodeURIComponent};
  vm.createContext(c);
  cargarEmailAdminMx(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-auth.js"),"utf8"),c);
  return {auth:c.mxCrearAuthAdmin(),context:c,avanzar(ms){ahora+=ms;}};
}
test("solo la cuenta autorizada inicia sesión y renueva el token",async()=>{
  let llamadas=0;
  const x=crear(async url=>{
    llamadas++;
    return {ok:true,json:async()=>url.includes("signInWithPassword")
      ? {localId:"admin",idToken:"primero",refreshToken:"refresco",expiresIn:"120"}
      : {user_id:"admin",id_token:"segundo",refresh_token:"nuevo",expires_in:"3600"}};
  });
  await x.auth.entrar("admin@example.invalid","clave");
  assert.equal(await x.auth.token(),"primero");
  x.avanzar(61000);
  assert.equal(await x.auth.token(),"segundo");
  assert.equal(llamadas,2);
  x.auth.salir();await assert.rejects(x.auth.token(),/no iniciada/);
});
test("rechaza otras cuentas y no restaura una sesión cancelada",async()=>{
  let resolver;
  const x=crear(()=>new Promise(r=>{resolver=r;}));
  const pendiente=x.auth.entrar("a","b");
  x.auth.salir();
  resolver({ok:true,json:async()=>({localId:"admin",idToken:"a",refreshToken:"b",expiresIn:3600})});
  await assert.rejects(pendiente,/sesión cambió/);
  await assert.rejects(x.auth.token(),/no iniciada/);
  const y=crear(async()=>({ok:true,json:async()=>({localId:"otra",idToken:"a",refreshToken:"b",expiresIn:3600})}));
  await assert.rejects(y.auth.entrar("a","b"),/no está autorizada/);
  await assert.rejects(y.auth.token(),/no iniciada/);
});
test("una renovación forzada comparte la petición y no renueva dos veces un token antiguo",async()=>{
  let renovaciones=0, resolver;
  const x=crear(async url=>{
    if(url.includes("signInWithPassword"))return {ok:true,json:async()=>({localId:"admin",idToken:"primero",refreshToken:"r",expiresIn:"3600"})};
    renovaciones++;
    return new Promise(resolve=>{resolver=resolve;});
  });
  await x.auth.entrar("a","b");
  const a=x.auth.token("primero"), b=x.auth.token("primero");
  assert.equal(renovaciones,1);
  resolver({ok:true,json:async()=>({user_id:"admin",id_token:"segundo",refresh_token:"r",expires_in:"3600"})});
  assert.equal(await a,"segundo");assert.equal(await b,"segundo");
  assert.equal(await x.auth.token("primero"),"segundo");
  assert.equal(renovaciones,1);
});
test("las peticiones administrativas envían auth y renuevan un token rechazado",async()=>{
  const autorizaciones=[];
  let primera=true;
  const x=crear(async(url,opciones)=>{
    if(url.includes("signInWithPassword"))return {ok:true,json:async()=>({localId:"admin",idToken:"primero",refreshToken:"r",expiresIn:"3600"})};
    if(url.includes("securetoken"))return {ok:true,json:async()=>({user_id:"admin",id_token:"segundo",refresh_token:"r2",expires_in:"3600"})};
    autorizaciones.push(decodeURIComponent(url.match(/[?&]auth=([^&]+)/)[1]));
    if(primera){
      primera=false;
      return {ok:false,status:401,clone:()=>({json:async()=>({error:"Auth token is expired"})})};
    }
    return {ok:true,status:200};
  });
  await x.auth.entrar("admin@example.invalid","clave");
  const respuesta=await x.auth.fetch("https://firebase.test/config.json?cache=no",{method:"PUT",body:"{}"});
  assert.equal(respuesta.status,200);
  assert.deepEqual(autorizaciones,["primero","segundo"]);
});
test("la sesión anónima se renueva sin crear otra identidad",async()=>{
  const valoresLocal=new Map(), valoresSesion=new Map(), crearAlmacenamiento=valores=>({
    getItem:k=>valores.get(k)||null,
    setItem:(k,v)=>valores.set(k,v),
    removeItem:k=>valores.delete(k)
  });
  let altas=0, renovaciones=0;
  const c={
    FB_API_KEY:"test",MX_ADMIN_UID:"admin",Date,Promise,Number,encodeURIComponent,
    window:{localStorage:crearAlmacenamiento(valoresLocal),sessionStorage:crearAlmacenamiento(valoresSesion)},
    fetch:async url=>{
      if(url.includes("accounts:signUp")){
        altas++;
        return {ok:true,json:async()=>({localId:"anon",idToken:"anon-1",refreshToken:"refresh-1",expiresIn:"3600"})};
      }
      renovaciones++;
      return {ok:true,json:async()=>({user_id:"anon",id_token:"anon-2",refresh_token:"refresh-2",expires_in:"3600"})};
    }
  };
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-auth.js"),"utf8"),c);
  assert.equal(await c.mxAuthAnonimo.token(),"anon-1");
  assert.equal(await c.mxAuthAnonimo.token(),"anon-1");
  assert.equal(valoresLocal.get("mxp_firebase_anon_refresh"),"refresh-1");
  assert.equal(altas,1);
  c.window.sessionStorage=crearAlmacenamiento(new Map());
  const siguiente=c.mxCrearAuthAnonima();
  assert.equal(await siguiente.token(),"anon-2");
  assert.equal(siguiente.uid(),"anon");
  assert.equal(valoresLocal.get("mxp_firebase_anon_refresh"),"refresh-2");
  assert.equal(altas,1);
  assert.equal(renovaciones,1);
});
test("migra la sesión Firebase anónima heredada de sessionStorage",async()=>{
  const valoresLocal=new Map(),valoresSesion=new Map([["mxp_firebase_anon_refresh","refresh-viejo"]]);
  function almacenamiento(valores) {
    return {
      getItem:k=>valores.get(k)||null,
      setItem:(k,v)=>valores.set(k,v),
      removeItem:k=>valores.delete(k)
    };
  }
  const c={
    FB_API_KEY:"test",MX_ADMIN_UID:"admin",Date,Promise,Number,encodeURIComponent,
    window:{localStorage:almacenamiento(valoresLocal),sessionStorage:almacenamiento(valoresSesion)},
    fetch:async()=>({ok:true,json:async()=>({
      user_id:"anon",id_token:"anon-renovado",refresh_token:"refresh-nuevo",expires_in:"3600"
    })})
  };
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..","mx-auth.js"),"utf8"),c);
  assert.equal(valoresLocal.get("mxp_firebase_anon_refresh"),"refresh-viejo");
  assert.equal(valoresSesion.has("mxp_firebase_anon_refresh"),false);
  assert.equal(await c.mxAuthAnonimo.token(),"anon-renovado");
  assert.equal(c.mxAuthAnonimo.uid(),"anon");
  assert.equal(valoresLocal.get("mxp_firebase_anon_refresh"),"refresh-nuevo");
});
