import{t as e}from"./gsap.CvDoa17S.js";import{a as t,i as n,n as r,o as i,r as a}from"./empty-pixel.uD8Jmo4i.js";function o(e){let t=`      edge = clamp(1. - maskX * maskY, 0., 1.);`;if(e.indexOf(t)===-1||!e.includes(`uniform float u_shape;`))return null;let n=`${t}
      vec2 floodP = (borderUV - vec2(u_floodX, u_floodY)) * vec2(ratio, 1.);
      float floodA = atan(floodP.y, floodP.x);
      float floodWob = 1. + .07 * sin(3. * floodA + u_time * 1.7) + .05 * sin(5. * floodA - u_time * 2.3) + .05 * snoise(floodP * 2.5 + u_time * .35);
      float floodIn = (u_floodR * floodWob - length(floodP)) / .16;
      edge = max(edge, 1. - clamp(floodIn, 0., 1.));`;return e.replace(`uniform float u_shape;`,`uniform float u_shape;
uniform float u_floodX;
uniform float u_floodY;
uniform float u_floodR;`).replace(t,n)}function s(e){let t=[[`uniform sampler2D u_image;`,`uniform sampler2D u_image;
uniform sampler2D u_image2;
uniform float u_morph;
uniform float u_melt;`],[`vec4 img = textureGrad(u_image, uv, dudx, dudy);`,`float mt = u_morph;
  float swell = sin(3.14159265 * mt);
  // Flow: the metal's surface drifts like liquid (a slow domain warp of the
  // shapes), a touch at rest and strongly while it changes shape.
  float warpAmp = 0.006 + 0.028 * swell;
  vec2 fuv = uv + warpAmp * vec2(
    sin(uv.y * 6.0 + u_time * 1.3) + 0.5 * sin(uv.y * 11.0 - u_time * 1.7),
    cos(uv.x * 5.5 - u_time * 1.1) + 0.5 * cos(uv.x * 9.0 + u_time * 1.5));
  vec4 imgA = textureGrad(u_image, fuv, dudx, dudy);
  vec4 imgB = textureGrad(u_image2, fuv, dudx, dudy);
  // a fine wobble: a hair of life at rest, and what breaks the shape into
  // blobs as the hero scrolls away
  float wob = sin(uv.x * 8.0 + u_time * 1.3) * sin(uv.y * 6.5 - u_time * 1.05)
            + 0.6 * sin((uv.x - uv.y) * 11.0 + u_time * 1.7)
            + 0.35 * sin(length(uv - 0.5) * 18.0 - u_time * 2.1);
  // the morph's own undulation: slow and large, so mid-transit the metal
  // breathes like a blob instead of rippling
  float wobSlow = sin(uv.x * 4.5 + u_time * 1.1) * sin(uv.y * 3.8 - u_time * 0.9)
                + 0.5 * sin((uv.x + uv.y) * 6.0 + u_time * 1.25);
  // The blue channel is each shape's signed distance field: 0.5 on the
  // outline, more inside, less outside (scripts/liquid-sdf.mjs). Blending two
  // distance fields makes one outline flow continuously into the other.
  float ease = mt * mt * (3.0 - 2.0 * mt);
  float lin = mix(imgA.b, imgB.b, ease);
  // Shapes that barely overlap thin out mid-way in a plain blend, so lean on
  // a smooth union while the metal travels: the goo that bridges them. At
  // rest (a morph of 0 or 1) it's exactly one shape.
  float gooK = 0.08 + 0.06 * swell; // fatter bridges mid-flow, like metaballs
  float gooH = clamp(0.5 + 0.5 * (imgB.b - imgA.b) / gooK, 0.0, 1.0);
  float goo = mix(imgA.b, imgB.b, gooH) + gooK * gooH * (1.0 - gooH);
  float blend = mix(lin, mix(goo, lin, ease), 0.5 * swell);
  // Metaballs: while the metal changes, droplets bud off it, orbit and fold
  // back in (a smooth union with the shape). At rest they vanish entirely.
  float drops = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float a = u_time * (0.9 + 0.35 * fi) + fi * 2.1;
    float orbit = 0.2 + 0.07 * sin(u_time * 0.7 + fi * 1.7);
    vec2 c = vec2(0.5) + orbit * vec2(cos(a), sin(a * 1.3));
    float r = (0.045 + 0.015 * sin(u_time * 1.9 + fi)) * swell;
    drops = max(drops, 0.48 + (r - length(uv - c)) * 2.67);
  }
  float dk = 0.001 + 0.12 * swell;
  float dh = clamp(0.5 + 0.5 * (drops - blend) / dk, 0.0, 1.0);
  blend = mix(blend, drops, dh) + dk * dh * (1.0 - dh);
  // a slow undulation mid-travel; u_melt erodes the shape into wobbling
  // blobs as the hero scrolls away
  // The metal breathes: a slow undulation that never stops (so even at rest
  // it reads as liquid, not a sticker), swelling while it flows between
  // shapes. u_melt erodes it into wobbling blobs as the hero scrolls away.
  float field = blend + wob * (0.004 + 0.08 * u_melt) + wobSlow * (0.018 + 0.03 * swell) - u_melt * 0.12;
  float aa = max(fwidth(field), 0.002) * 1.2;
  float flowing = smoothstep(0.5 - aa, 0.5 + aa, field);
  // Mid-morph the rim comes from the live outline, so the chrome follows the
  // moving shape instead of painting old edges onto new metal (the pale
  // patches). At rest it's Paper's own rim, so each shape looks as designed.
  float liveRim = clamp(1.0 - (field - 0.5) * 4.0, 0.0, 1.0);
  float rimMix = smoothstep(0.0, 0.35, swell);
  vec4 img = vec4(mix(mix(imgA.r, imgB.r, mt), liveRim, rimMix), flowing, 0.0, 1.0);`],[`edge = blurEdge3x3(u_image, uv, dudx, dudy, 6., edgeRaw);`,`edge = mix(mix(blurEdge3x3(u_image, fuv, dudx, dudy, 6., edgeRaw), blurEdge3x3(u_image2, fuv, dudx, dudy, 6., edgeRaw), u_morph), liveRim, rimMix);`]],n=e;for(let[e,r]of t){if(!n.includes(e))return null;n=n.replace(e,r)}return n}function c(e){let t=new Image;return t.crossOrigin=`anonymous`,t.src=e,t.decode().then(()=>t)}function l(e={}){return{u_colorBack:r(e.colorBack??`#ffffff`),u_colorTint:r(e.colorTint??`#ffffff`),u_isImage:!!e.image,u_shape:a[e.shape??`metaballs`],u_repetition:e.repetition??2,u_softness:e.softness??.1,u_shiftRed:e.shiftRed??.3,u_shiftBlue:e.shiftBlue??.3,u_distortion:e.distortion??.07,u_contour:e.contour??.4,u_angle:e.angle??70,u_fit:t.contain,u_scale:e.scale??.6,u_rotation:0,u_offsetX:0,u_offsetY:0,u_originX:.5,u_originY:.5,u_worldWidth:0,u_worldHeight:0}}async function u(t,r={}){let a=window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,u=r.image&&r.image2?s(n):null,d=r.flood&&!r.image?o(n):null,[f,p]=await Promise.all([c(r.image??`data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==`),u?c(r.image2):null]),m={...l(r),u_image:f};d&&Object.assign(m,{u_floodX:.5,u_floodY:.5,u_floodR:0}),u&&p&&(m.u_image2=p,m.u_morph=r.initialMorph??0,m.u_melt=0);let h=new i(t,u??d??n,m,void 0,a?0:r.speed??1,2400,1,1638400),g={v:r.initialMorph??0},_=()=>h.setUniforms({u_morph:g.v}),v=(t,n)=>e.to(g,{v:t,duration:n,ease:`power3.inOut`,onUpdate:_,overwrite:!0}),y=new Map,b=e=>(y.has(e)||y.set(e,c(e).catch(t=>(y.delete(e),Promise.reject(t)))),y.get(e)),x=null,S=!1,C=()=>{S=!1,x?.kill(),x=null},w=r.sequence??[r.image,r.image2].filter(e=>!!e),T=(t=0)=>{if(!u||a||S||w.length<2)return;S=!0;let n=r.morph?.holdA??1,i=r.morph?.holdB??.6,o=r.morph?.travel??.75,s=t,c=()=>{let t=(s+1)%w.length,r=b(w[t]);x=e.delayedCall(s===0?n:i,async()=>{let e=await r.catch(()=>null);if(!S)return;if(!e)return s=t,c();let n=g.v<.5;h.setUniforms(n?{u_image2:e}:{u_image:e}),x=v(+!!n,o).eventCallback(`onComplete`,()=>(s=t,c()))})};c()};r.autoMorph!==!1&&T();let E={};return{mount:h,startLoop:T,morphTo(t,n=2,r=`sine.inOut`){return C(),e.to(g,{v:t,duration:n,ease:r,onUpdate:_,overwrite:!0})},async formInto(t,n=.6,r=`power3.inOut`){C();let i=await b(t).catch(()=>null);if(!i||!u)return;let a=g.v<.5;return h.setUniforms(a?{u_image2:i}:{u_image:i}),e.to(g,{v:+!!a,duration:n,ease:r,onUpdate:_,overwrite:!0})},setMorph(t){C(),e.killTweensOf(g),g.v=t,_()},indexOf:e=>w.indexOf(e),tweenLook(t,n=2,i=`sine.inOut`){let a={repetition:r.repetition??2,softness:r.softness??.1,distortion:r.distortion??.07,scale:r.scale??.6,...E};return Object.assign(E,a),e.to(E,{...t,duration:n,ease:i,onUpdate:()=>h.setUniforms({u_repetition:E.repetition,u_softness:E.softness,u_distortion:E.distortion,u_scale:E.scale})})},setLook(e){Object.assign(E,e),h.setUniforms({...e.repetition!=null&&{u_repetition:e.repetition},...e.softness!=null&&{u_softness:e.softness},...e.distortion!=null&&{u_distortion:e.distortion},...e.scale!=null&&{u_scale:e.scale}})},setFlood(e,t,n){d&&h.setUniforms({u_floodX:e,u_floodY:t,u_floodR:n})},setMelt(e){u&&h.setUniforms({u_melt:e})},dispose(){C(),h.dispose()}}}export{u as n,l as t};