// Wax seal and pen as real 3D objects. Source of static/js/scene3d.js:
//   npm i three esbuild
//   npx esbuild scene3d.js --bundle --minify --format=iife --global-name=DocSign3D --outfile=../../static/js/scene3d.js
// Every object draws straight to its own canvas: copying between canvases costs more than drawing.
import {
    ACESFilmicToneMapping, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight,
    ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, OrthographicCamera,
    PMREMGenerator, Scene, Shape, SphereGeometry, TorusGeometry, Vector2, WebGLRenderer, BackSide, SRGBColorSpace, Path,
} from 'three';

function studioLight(renderer) {
    // A photo studio made of light panels: this is what the lacquer and the metal reflect.
    const room = new Scene();
    room.add(new Mesh(new SphereGeometry(20, 32, 16), new MeshBasicMaterial({ color: new Color('#39285f'), side: BackSide })));
    const panel = (w, h, x, y, z, color, power) => {
        const m = new Mesh(new BoxGeometry(w, h, .1), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
        m.position.set(x, y, z);
        m.lookAt(0, 0, 0);
        room.add(m);
    };
    panel(9, 5, -7, 9, 8, '#fff8f2', 9);
    panel(2.2, 12, 11, 2, 6, '#ece5ff', 7);
    panel(12, 2, 0, -10, 5, '#7b5cf0', 2.4);
    panel(3, 9, -12, -1, 3, '#f3edff', 3.4);
    panel(5, 5, 4, 6, -12, '#d6ccff', 3);
    const pmrem = new PMREMGenerator(renderer);
    const light = pmrem.fromScene(room, .035).texture;
    pmrem.dispose();
    return light;
}

const lacquer = (color, extra) => new MeshPhysicalMaterial({ color, roughness: .34, clearcoat: .85, clearcoatRoughness: .2, envMapIntensity: .95, ...extra });
const metal = (color, extra) => new MeshPhysicalMaterial({ color, metalness: 1, roughness: .2, envMapIntensity: 1.15, ...extra });
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x, c, w) => Math.exp(-((x - c) ** 2) / (w * w));


// Glass shield of the security section: four layers, each saved as its own picture.
//   npx esbuild shield.js --bundle --format=iife --global-name=Shield --outfile=shield-out.js
function outline(scale = 1, Kind = Shape) {
    const s = new Kind(), k = (x, y) => [x * scale, y * scale + (scale - 1) * .02];
    s.moveTo(...k(0, 1.18));
    s.bezierCurveTo(...k(.3, 1.02), ...k(.62, .9), ...k(.95, .84));
    s.bezierCurveTo(...k(.985, .835), ...k(1, .81), ...k(1, .775));
    s.lineTo(...k(1, .12));
    s.bezierCurveTo(...k(1, -.56), ...k(.6, -1), ...k(0, -1.24));
    s.bezierCurveTo(...k(-.6, -1), ...k(-1, -.56), ...k(-1, .12));
    s.lineTo(...k(-1, .775));
    s.bezierCurveTo(...k(-1, .81), ...k(-.985, .835), ...k(-.95, .84));
    s.bezierCurveTo(...k(-.62, .9), ...k(-.3, 1.02), ...k(0, 1.18));
    return s;
}
const plate = (shape, depth, bevel, segments = 10) => new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: segments, curveSegments: 48 });
// flat faces are slightly domed for the light, so they catch it in soft gradients
function domed(material, x, y) {
    material.onBeforeCompile = (shader) => {
        shader.vertexShader = 'varying vec3 vSpot;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;');
        shader.fragmentShader = 'varying vec3 vSpot;\n' + shader.fragmentShader
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = normalize(normal + vec3(vSpot.x * ${x.toFixed(2)}, vSpot.y * ${y.toFixed(2)}, 0.));`)
            .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\nclearcoatNormal = normal;');
    };
    return material;
}
const layers = {
    back: () => new Mesh(plate(outline(.95), .05, .05), domed(lacquer('#2a1272', { roughness: .38, clearcoat: 1, clearcoatRoughness: .22, envMapIntensity: .9 }), .62, .5)),
    frame: () => {
        const s = outline(.965);
        s.holes.push(outline(.84, Path));
        return new Mesh(plate(s, .1, .034, 12), domed(lacquer('#4a22d4', { roughness: .3, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: 1.05 }), .5, .42));
    },
    glass: () => new Mesh(plate(outline(.86), .02, .085, 18), domed(new MeshPhysicalMaterial({ color: '#000', roughness: .1, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.05, specularIntensity: 1 }), .75, .62)),
};
export function draw(kind, turn, size = 900) {
    const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(size, size, false);
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = kind === 'glass' ? 1 : 1.15;
    const scene = new Scene(), group = new Group();
    scene.environment = studioLight(renderer);
    scene.environmentIntensity = kind === 'glass' ? .42 : 1;
    group.add(layers[kind]());
    group.rotation.set(turn.x, turn.y, 0);
    const sun = new DirectionalLight('#fff6ef', 1.8), rim = new DirectionalLight('#a894ff', 1.6);
    sun.position.set(-3, 5, 6);
    rim.position.set(5, -2, 2);
    scene.add(group, sun, rim);
    const camera = new OrthographicCamera(-1.3, 1.3, 1.3, -1.3, -10, 10);
    camera.position.z = 5;
    renderer.render(scene, camera);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    x.drawImage(renderer.domElement, 0, 0);
    if (kind === 'glass') { // only the reflections and a light tint stay, the rest is clear
        const d = x.getImageData(0, 0, size, size), p = d.data;
        for (let i = 0; i < p.length; i += 4) {
            const cover = p[i + 3] / 255;
            if (!cover) continue;
            const light = Math.max(p[i], p[i + 1], p[i + 2]) / 255, tint = .1;
            const a = Math.max(light, .001) * (1 - tint) + tint;
            [255, 214, 222].forEach((t, n) => { p[i + n] = Math.min(255, (p[i + n] * (1 - tint) + t * tint * .6) / a); });
            p[i + 3] = 255 * a * cover;
        }
        x.putImageData(d, 0, 0);
    }
    renderer.dispose();
    return c;
}
