import * as THREE from 'three';

/**
 * How everything in the game answers the light, as if it were painted: a side is lit, or it is in shade, with only a short
 * step between. Three.js builds the surfaces from these pieces, so one change here reaches every place, wizard and boss.
 */
const CHUNK = THREE.ShaderChunk as Record<string, string>, PLAIN = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';
if (CHUNK.lights_lambert_pars_fragment.includes(PLAIN)) CHUNK.lights_lambert_pars_fragment = CHUNK.lights_lambert_pars_fragment.replace(PLAIN, `float face = dot( geometryNormal, directLight.direction );
	float dotNL = smoothstep( 0.02, 0.4, face ) * ( 0.72 + 0.28 * saturate( face ) );`);
