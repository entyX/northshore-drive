/** Makes shiny materials, such as the player's car and clothes, follow the Model and Blueprint styles like the rest of the city. */
import { U } from './materials.js';
const LOOK = 'uniform float uLook;';
export function restyle(root) {
  root.traverse((o) => { for (const m of [o.material].flat()) {
    if (!m || m.userData.restyled || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial)) continue; m.userData.restyled = true; const was = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (s, r) => { was?.call(m, s, r); s.uniforms.uLook = U.uLook; if (!s.fragmentShader.includes(LOOK)) s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${LOOK}`);
      // Model: pale clay with a hint of the colour. Blueprint: dark blue with a soft glow. Both without reflections.
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat ink_=clamp(dot(diffuseColor.rgb,vec3(.3,.6,.1))*1.4,0.,1.);if(uLook>1.5)diffuseColor.rgb=vec3(.02,.1,.17);else if(uLook>.5)diffuseColor.rgb=mix(vec3(.75,.74,.71),diffuseColor.rgb,.2);')
        .replace('#include <opaque_fragment>', `if(uLook>.5){outgoingLight=${m.isMeshLambertMaterial ? '(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)' : 'totalDiffuse'}+totalEmissiveRadiance*(uLook>1.5?.35:.6);if(uLook>1.5)outgoingLight+=mix(vec3(.01,.05,.08),vec3(.05,.27,.38),ink_)*(.35+.65*pow(1.-abs(normalize(normal).z),1.5));}\n#include <opaque_fragment>`); };
    m.customProgramCacheKey = () => `${key()}restyled`; m.needsUpdate = true;
  } }); return root;
}
