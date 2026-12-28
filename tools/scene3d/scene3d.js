// Wax seal and pen as real 3D objects. Source of static/js/scene3d.js:
//   npm i three esbuild
//   npx esbuild scene3d.js --bundle --minify --format=iife --global-name=DocSign3D --outfile=../../static/js/scene3d.js
// Every object draws straight to its own canvas: copying between canvases costs more than drawing.
import {
    ACESFilmicToneMapping, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight,
    ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, OrthographicCamera,
    PMREMGenerator, Scene, Shape, SphereGeometry, TorusGeometry, Vector2, WebGLRenderer, BackSide, SRGBColorSpace,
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

/* Wax that was poured and pressed: uneven edge, raised rim, a stamped field. */
function waxGeometry() {
    const rings = 90, sides = 220, pos = [], index = [];
    const edge = (a) => 1 + .03 * Math.sin(3 * a + .6) + .024 * Math.sin(5 * a + 2.1) + .016 * Math.sin(8 * a + 4) + .02 * Math.sin(13 * a + 1);
    for (let i = 0; i <= rings; i++) {
        const r = i / rings;
        for (let j = 0; j < sides; j++) {
            const a = j / sides * Math.PI * 2, R = r * (1 + (edge(a) - 1) * smooth(.55, 1, r));
            const swell = 1 + .16 * Math.sin(4 * a + 1.3) + .1 * Math.sin(7 * a);
            // hand-pressed field: slightly hollow and uneven, so it never mirrors a light panel flat
            let h = .1 + .05 * r * r + .006 * Math.sin(5 * R * Math.cos(a) + 1) * Math.sin(6 * R * Math.sin(a));
            h += .035 * bump(r, .635, .026);
            h += .16 * swell * smooth(.66, .8, r);
            h += .008 * Math.sin(9 * a + r * 14) * smooth(.7, .85, r);
            if (r > .8) h = (h + .02) * Math.sqrt(Math.max(0, 1 - ((r - .8) / .2) ** 2)) - .02;
            pos.push(R * Math.cos(a), R * Math.sin(a), h);
        }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
        const a = i * sides + j, b = i * sides + (j + 1) % sides, c = a + sides, d = b + sides;
        index.push(a, c, b, b, c, d);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
}

let sealParts = null; // the shapes and materials are the same for every seal on the page
function makeSeal() {
    if (sealParts) return { group: sealParts.clone(), box: [-1.22, 1.22, 1.22, -1.22] };
    const group = new Group();
    const wax = lacquer('#b8362a', { roughness: .42, clearcoat: .62, clearcoatRoughness: .3, sheen: .35, sheenColor: new Color('#ffab98'), sheenRoughness: .5 });
    group.add(new Mesh(waxGeometry(), wax));
    const dots = lacquer('#d9563f'), bead = new SphereGeometry(.014, 10, 8);
    for (let i = 0; i < 40; i++) {
        const a = i / 40 * Math.PI * 2, m = new Mesh(bead, dots);
        m.position.set(Math.cos(a) * .56, Math.sin(a) * .56, .13);
        group.add(m);
    }
    const s = new Shape(), pts = [[-.34, .0], [-.24, .1], [-.09, -.05], [.24, .3], [.34, .2], [-.09, -.25]];
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const check = new Mesh(new ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .034, bevelThickness: .05, bevelSegments: 5, curveSegments: 6 }),
        lacquer('#fff0e8', { roughness: .36, envMapIntensity: .95 }));
    check.position.set(0, 0, .12);
    group.add(check);
    sealParts = group.clone();
    return { group, box: [-1.22, 1.22, 1.22, -1.22] };
}

/* Units are those of the drawn pen (70 x 340, tip at 35.5 / 336), so both match to the pixel. */
function makePen() {
    const group = new Group(), body = new Group();
    const lathe = (pts) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), 64);
    const wine = lacquer('#2e0e60', { roughness: .22, clearcoat: 1, clearcoatRoughness: .08 });
    const gold = metal('#e9b99a');
    const add = (g, m) => { const mesh = new Mesh(g, m); body.add(mesh); return mesh; };
    add(lathe([[0, 326], [5, 325.4], [8.4, 322.5], [9.8, 317], [10.2, 306], [10.6, 280], [11, 279]]), wine);
    add(lathe([[10.8, 281], [13.6, 280], [14.2, 276], [14.2, 270], [13.6, 266], [12.6, 265]]), gold);
    add(lathe([[13, 266], [15.4, 262], [16.1, 240], [16.4, 212], [16.4, 208]]), wine);
    add(lathe([[16.3, 212.5], [17.4, 211.6], [17.8, 209], [17.4, 206.4], [16.4, 205.6]]), gold);
    add(lathe([[16.4, 207], [16.4, 160], [15.8, 120], [14.4, 90], [13.4, 88]]), wine);
    add(lathe([[13.2, 91], [14.6, 90], [15, 87], [14.6, 82], [13, 80.6]]), gold);
    add(lathe([[13, 82], [12.2, 72], [10.8, 60], [10.2, 54], [9, 53]]), wine);
    const nib = add(lathe([[8.8, 56], [9.6, 48], [9.8, 40], [8, 26], [4.4, 12], [1.2, 1.6], [.5, .2], [0, 0]]), metal('#f8d8bf', { roughness: .24, envMapIntensity: 1.5 }));
    nib.scale.z = .5;
    const dark = new MeshBasicMaterial({ color: '#160838' });
    const slit = add(new BoxGeometry(.8, 26, .4), dark);
    slit.position.set(0, 15.5, 3);
    slit.rotation.x = -.13;
    const hole = add(new CylinderGeometry(1.9, 1.9, .6, 20), dark);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(0, 29.5, 4.35);
    const clip = add(new BoxGeometry(3.4, 62, 1.8), gold);
    clip.position.set(0, 240, 19.4);
    const ball = add(new SphereGeometry(3, 18, 12), gold);
    ball.position.set(0, 211, 19);
    ball.scale.y = 1.4;
    group.add(body);
    return { group, body, box: [-35.5 - 26, 35.5 + 26, 352, -16] };
}

const makers = { seal: makeSeal, pen: makePen };

// One WebGL context for all objects: every extra context costs a lot of video memory.
// The finished picture is handed over to the page canvas without copying.
let shared = null;
function studio(width, height) {
    if (!shared) {
        const canvas = window.OffscreenCanvas ? new OffscreenCanvas(width, height) : document.createElement('canvas');
        const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
        renderer.toneMapping = ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
        renderer.outputColorSpace = SRGBColorSpace;
        shared = { canvas, renderer, light: studioLight(renderer), width: 0, height: 0 };
    }
    if (shared.width !== width || shared.height !== height) {
        shared.renderer.setSize(width, height, false);
        Object.assign(shared, { width, height });
    }
    return shared;
}

// Turns a <canvas> into a live 3D object. turn = { x, y, z, roll } in radians, set from outside.
export function mount(canvas, kind, width = 384, height = 384) {
    const made = makers[kind](), scene = new Scene(), [l, r, t, b] = made.box;
    const camera = new OrthographicCamera(l, r, t, b, -900, 900);
    camera.position.z = 500;
    scene.environment = studio(width, height).light;
    const sun = new DirectionalLight('#fff6ef', 2.1);
    sun.position.set(-3, 5, 6);
    const rim = new DirectionalLight('#a894ff', 1.1);
    rim.position.set(5, -3, 2);
    scene.add(sun, rim, made.group);
    canvas.width = width;
    canvas.height = height;
    const flat = shared.canvas.transferToImageBitmap ? null : canvas.getContext('2d');
    const direct = flat ? null : canvas.getContext('bitmaprenderer');
    const turn = { x: 0, y: 0, z: 0, roll: 0 };
    let drawn = '';
    return {
        turn,
        draw() {
            const key = [turn.x, turn.y, turn.z, turn.roll].map((v) => v.toFixed(3)).join();
            if (key === drawn) return;
            drawn = key;
            const at = studio(width, height);
            made.group.rotation.set(turn.x, turn.y, turn.z);
            if (made.body) made.body.rotation.y = turn.roll;
            at.renderer.render(scene, camera);
            if (direct) direct.transferFromImageBitmap(at.canvas.transferToImageBitmap());
            else { flat.clearRect(0, 0, width, height); flat.drawImage(at.canvas, 0, 0); }
        },
    };
}
