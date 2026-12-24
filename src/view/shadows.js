// Three's PCF filter takes 17 samples per pixel, which costs integrated GPUs more than the
// rest of the frame. Four samples with bilinear weights look just as smooth at this scale.
import { ShaderChunk } from 'three'

const from = '\t\t\tshadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );'
const to = `
      vec2 tx = 1.0 / shadowMapSize;
      vec2 q = shadowCoord.xy * shadowMapSize - 0.5;
      vec2 w = fract( q );
      vec2 o = ( floor( q ) + 0.5 ) * tx;
      shadow = mix(
        mix( texture2DCompare( shadowMap, o, shadowCoord.z ), texture2DCompare( shadowMap, o + vec2( tx.x, 0.0 ), shadowCoord.z ), w.x ),
        mix( texture2DCompare( shadowMap, o + vec2( 0.0, tx.y ), shadowCoord.z ), texture2DCompare( shadowMap, o + tx, shadowCoord.z ), w.x ), w.y );`
const key = 'shadowmap_pars_fragment'
if (ShaderChunk[key].includes(from.trim())) ShaderChunk[key] = ShaderChunk[key].replace(from.trim(), to)
else console.warn('[shadows] three changed its shadow shader; using plain hard shadows')
