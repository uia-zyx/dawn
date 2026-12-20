const $ = id => document.getElementById(id);

const scene = new THREE.Scene();

const camera = new THREE.OrthographicCamera(
    -20, 20, 15, -15, .1, 170
);

const renderer = new THREE.WebGLRenderer({
    canvas: $("game"),
    antialias: false,
    powerPreference: "high-performance"
});

renderer.setPixelRatio(1);

scene.background = new THREE.Color(0x91b6c4);
scene.fog = new THREE.FogExp2(0x91b6c4, .011);

const ambient = new THREE.HemisphereLight(
    0xffefcf, 0x708377, 1.8
);

const sun = new THREE.DirectionalLight(0xffe6bc, 2);
sun.position.set(-20, 35, 18);

scene.add(ambient, sun, sun.target);
sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-28,right:28,top:28,bottom:-28,near:1,far:100});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.normalBias=.036;
sun.shadow.bias=-.0003;
renderer.shadowMap.type=THREE.PCFShadowMap;

const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const material = new THREE.MeshLambertMaterial({
    flatShading: true
});

const dummy = new THREE.Object3D();
const paint = new THREE.Color();

function resize() {
    let aspect = innerWidth / innerHeight;
    let height = Math.min(24, 44 / aspect);

    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.left = -height * aspect / 2;
    camera.right = height * aspect / 2;
    camera.updateProjectionMatrix();

    renderer.setSize(
        Math.max(1, Math.floor(innerWidth * .76)),
        Math.max(1, Math.floor(innerHeight * .76)),
        false
    );
}

addEventListener("resize", resize);
resize();

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function seeded(x, z) {
    let s = (Math.imul(x, 73856093)
        ^ Math.imul(z, 19349663)
        ^ 918273) >>> 0;

    return function() {
        s += 0x6D2B79F5;
        let t = s;
        t = Math.imul(t ^ t >>> 15, t | 1);
        t ^= t + Math.imul(t ^ t >>> 7, t | 61);
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

// Быстрая пакетная отрисовка кубиков

class VoxelBatch {
    constructor(capacity) {
        this.capacity = capacity;

        this.mesh = new THREE.InstancedMesh(
            boxGeometry, material, capacity
        );

        this.mesh.frustumCulled = false;
        this.mesh.castShadow=this.mesh.receiveShadow=true;
        this.mesh.count = 0;

        scene.add(this.mesh);
        this.count = 0;
    }

    begin() {
        this.count = 0;
    }

    box(x, y, z, w, h, d, color, angle = 0) {
        if (this.count >= this.capacity) return;

        dummy.position.set(x, y, z);
        dummy.scale.set(w, h, d);
        dummy.rotation.set(0, angle, 0);
        dummy.updateMatrix();

        this.mesh.setMatrixAt(this.count, dummy.matrix);
        this.mesh.setColorAt(this.count, paint.set(color));
        this.count++;
    }

    end() {
        this.mesh.count = this.count;
        this.mesh.instanceMatrix.needsUpdate = true;

        if (this.mesh.instanceColor)
            this.mesh.instanceColor.needsUpdate = true;
    }

    dispose() {
        scene.remove(this.mesh);
        this.mesh.dispose();
    }
}

const dynamic = new VoxelBatch(6000);

// Состояние игры

let player = {
    x: 4,
    z: 4,
    angle: 0,
    hp: 100,
    stamina: 100,
    meds: 2,
    car: null,
    invincible: 0,
    moving: false,
    step: 0
};

const weapons = [
    {
        name: "ПИСТОЛЕТ",
        mag: 12,
        ammo: 12,
        reserve: Infinity,
        damage: 38,
        delay: .24,
        reload: 1.05,
        pellets: 1,
        spread: .025,
        color: 0x333940
    },
    {
        name: "АВТОМАТ",
        mag: 30,
        ammo: 30,
        reserve: 150,
        damage: 24,
        delay: .085,
        reload: 1.55,
        pellets: 1,
        spread: .06,
        color: 0x485341
    },
    {
        name: "ДРОБОВИК",
        mag: 6,
        ammo: 6,
        reserve: 42,
        damage: 23,
        delay: .72,
        reload: 1.85,
        pellets: 8,
        spread: .23,
        color: 0x75432d
    }
];

let currentWeapon = 0;
let shootCD = 0;
let reloadTime = 0;

let zombies = [];
let particles = [];
let drops = [];
let tracers = [];
let cars = [];

let kills = 0;
let wave = 1;
let elapsed = 0;
let waveTime = 0;
let spawnTime = 0;
let dayTime = 9;

let state = "menu";
let shake = 0;
let damageFlash = 0;
let messageTime = 0;

let record = 0;

try {
    record = Number(localStorage.getItem("deadBlocksRecord") || 0);
} catch(e) {}

$("record").textContent = "РЕКОРД: " + record + " ЗОМБИ";

// Управление

const keys = {};
let mouseDown = false;

const mouse = {
    x: innerWidth / 2,
    y: innerHeight / 2
};

const raycaster = new THREE.Raycaster();

const aimPlane = new THREE.Plane(
    new THREE.Vector3(0, 1, 0), -1
);

const aimPoint = new THREE.Vector3();

addEventListener("mousemove", e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;

    $("crosshair").style.left = mouse.x + "px";
    $("crosshair").style.top = mouse.y + "px";
});

addEventListener("mousedown", e => {
    if (e.button === 0 && state === "playing")
        mouseDown = true;
});

addEventListener("mouseup", () => {
    mouseDown = false;
});

addEventListener("contextmenu", e => e.preventDefault());

addEventListener("keydown", e => {
    if($("modal").open)return;
    keys[e.code] = true;

    if (e.code === "Space") e.preventDefault();
    if (e.repeat) return;

    if (e.code === "Escape") {
        e.preventDefault();
        if (state === "playing") pauseGame();
        else if (state === "paused") resumeGame();
        return;
    }

    if (state !== "playing") return;

    if (e.code === "KeyQ") return contact();
    if (e.code === "KeyJ") return journal();
    if (e.code === "KeyE") toggleCar();
    if (e.code === "KeyR") reload();
    if (e.code === "KeyF") heal();

    if (e.code === "KeyP") {
        changeWeather((weatherIndex + 1) % weatherTypes.length);
    }

    for (let i = 0; i < 3; i++) {
        if (e.code === "Digit" + (i + 1)) {
            currentWeapon = i;
            reloadTime = 0;
            sound(470, .06, .04);
        }
    }
});

addEventListener("keyup", e => {
    keys[e.code] = false;
});

addEventListener("blur", () => {
    for (const k in keys) keys[k] = false;
    mouseDown = false;

    if (state === "playing") pauseGame();
});

// Звук

let audio;

function sound(freq, duration, volume = .08, type = "square") {
    if (!audio || muted) return;

    const oscillator = audio.createOscillator();
    const gain = audio.createGain();

    oscillator.type = type;

    oscillator.frequency.setValueAtTime(
        freq, audio.currentTime
    );

    oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(15, freq * .25),
        audio.currentTime + duration
    );

    gain.gain.setValueAtTime(volume, audio.currentTime);

    gain.gain.exponentialRampToValueAtTime(
        .001, audio.currentTime + duration
    );

    oscillator.connect(gain);
    gain.connect(audio.destination);

    oscillator.start();
    oscillator.stop(audio.currentTime + duration);
}

function noise(duration, volume) {
    if (!audio || muted) return;

    const size = Math.floor(audio.sampleRate * duration);

    const buffer = audio.createBuffer(
        1, size, audio.sampleRate
    );

    const data = buffer.getChannelData(0);

    for (let i = 0; i < size; i++) {
        data[i] = (Math.random() * 2 - 1)
            * Math.pow(1 - i / size, 3);
    }

    const src = audio.createBufferSource();
    const gain = audio.createGain();

    src.buffer = buffer;
    gain.gain.value = volume;

    src.connect(gain);
    gain.connect(audio.destination);
    src.start();
}

// Бесконечный мир

const CHUNK = 32;
const chunks = new Map();
const destroyed = new Set();
const generatedCars = new Set();
const collected = new Set();

const wallColors = [
    0xb29a7c,
    0x9c7770,
    0x8d9996,
    0xb7b1a3,
    0x927f69
];

const carColors = [
    0xb83e3a,
    0x316095,
    0xd7a641,
    0x47794a,
    0xe1e1d9,
    0x55545b
];

function createCar(x, z, color, angle = 0) {
    const car = {
        x, z,
        angle,
        color,
        speed: 0,
        vx: 0,
        vz: 0,
        hp: 160,
        maxHp: 160,
        hitCD: 0
    };

    cars.push(car);
    return car;
}

createCar(7, 5, 0xcf4035, 0);

function createChunk(cx, cz) {
    const key = cx + "," + cz;
    const random = seeded(cx, cz);

    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;

    const chunk = {
        key,
        x0, z0,
        objects: [],
        ground: [],
        batch: new VoxelBatch(1400),
        dirty: true
    };

    chunks.set(key, chunk);

    function ground(x, y, z, w, h, d, color) {
        chunk.ground.push([x, y, z, w, h, d, color]);
    }

    // Земля

    ground(
        x0 + 16, -.25, z0 + 16,
        32, .45, 32,
        random() > .5 ? 0x897a44 : 0x817644
    );

    // Дороги

    ground(x0 + 4, -.025, z0 + 16,
        8, .07, 32, 0x494649);

    ground(x0 + 20, -.025, z0 + 4,
        24, .07, 8, 0x494649);

    // Изношенные пешеходные переходы
    if((cx+cz)%2===0)for(let i=0;i<7;i++)
        ground(x0+9,.023,z0+.96+i,1.55,.02,.49,0xa79e85);
    for(let i=0;i<6;i++){
        ground(x0+.35,.025,z0+10+i*4,.08,.015,3.88,0xb7af94);
        ground(x0+7.65,.025,z0+10+i*4,.08,.015,3.88,0xb7af94);
    }
    // Дорожная разметка

    for (let i = 10; i < 32; i += 5) {
        ground(x0 + 4, .02, z0 + i,
            .14, .025, 2, 0xe6c66b);

        ground(x0 + i, .02, z0 + 4,
            2, .025, .14, 0xe6c66b);
    }

    // Тротуар

    ground(
        x0 + 8.6, .02, z0 + 20,
        1.2, .12, 24, 0x979b90
    );

    ground(
        x0 + 20.6, .02, z0 + 8.6,
        22.8, .12, 1.2, 0x979b90
    );

    // Пиксельная трава

    for (let i = 0; i < 70; i++) {
        let x = x0 + 9 + random() * 22;
        let z = z0 + 9 + random() * 22;

        ground(
            x, .015, z,
            .3 + random(), .055, .3 + random(),
            random() > .5 ? 0xb29a50 : 0x727038
        );
    }

    // Дополнительные детали используют отдельную последовательность.
    const detail=seeded(cx+43,cz-91);
    for(let i=0;i<165;i++){
        const x=detail()*32,z=detail()*32;
        if(x<8 || z<8){
            ground(x0+x,.016,z0+z,.05+detail()*.35,.01,.04+detail()*.3,detail()<.5?0x524f50:0x39393b);
        }else if(x>9 && z>9){
            ground(x0+x,.1,z0+z,.09,.13+detail()*.31,.11,detail()<.6?0xa38536:0xdbb859);
        }
    }
    for(let i=0;i<16;i++){
        ground(x0+8.08,.12,z0+9+i*1.48,.21,.23,1.43,0xac9f87);
        ground(x0+9+i*1.48,.12,z0+8.08,1.43,.23,.21,0xac9f87);
    }
    let objectIndex = 0;

    const placed=[];
    function addObject(type, x, z, w, d, hp, color, height) {
        const id = key + ":" + objectIndex++;

        if(type==="crate" && Math.hypot(x-centerX,z-centerZ)<2){
            x=centerX+(x<centerX?-3:3);
        }
        placed.push({x,z});
        if (destroyed.has(id)) return;

        chunk.objects.push({
            id, type, x, z, w, d,
            hp, maxHp: hp,
            color, height,
            chunk
        });
    }

    // Дома без крыши для обзора сверху

    let centerX = x0 + 19.5;
    let centerZ = z0 + 19.5;

    const wallColor =
        wallColors[Math.floor(random() * wallColors.length)];

    const building = random() > .19 || (cx===0 && cz===-1);

    if (building) {
        const half = 6;

        ground(
            centerX, .04, centerZ,
            12.5, .12, 12.5, 0x987c5c
        );

        for (let i = -3; i <= 3; i++) {
            // Передняя стена с дверью

            if (i !== 0) {
                addObject(
                    "wall",
                    centerX + i * 2,
                    centerZ + half,
                    2, .55, 95, wallColor, 2.35
                );
            }

            // Задняя стена

            if (i !== 1) {
                addObject(
                    "wall",
                    centerX + i * 2,
                    centerZ - half,
                    2, .55, 95, wallColor, 2.35
                );
            }

            if (Math.abs(i) < 3) {
                addObject(
                    "wall",
                    centerX - half,
                    centerZ + i * 2,
                    .55, 2, 95, wallColor, 2.35
                );

                if (i !== 0) {
                    addObject(
                        "wall",
                        centerX + half,
                        centerZ + i * 2,
                        .55, 2, 95, wallColor, 2.35
                    );
                }
            }
        }

        // Мебель и ящики

        for (let i = 0; i < 4; i++) {
            addObject(
                "crate",
                centerX + random() * 8 - 4,
                centerZ + random() * 8 - 4,
                1.15, 1.15, 35, 0x9e6335, 1.1
            );
        }

        let lootId = key + ":loot";
        let lootType = random() > .5 ? "med" : "ammo";

        if (!collected.has(lootId)
            && !drops.some(d => d.id === lootId)) {

            drops.push({
                x: centerX,
                z: centerZ,
                type: lootType,
                id: lootId,
                life: Infinity
            });
        }
    }

    // Деревья и кусты

    for (let i = 0; i < 13; i++) {
        let x = x0 + 10 + random() * 20;
        let z = z0 + 10 + random() * 20;

        if (building &&
            Math.abs(x - centerX) < 7.5 &&
            Math.abs(z - centerZ) < 7.5) continue;

        let tree = random() > .32;

        addObject(
            tree ? "tree" : "bush",
            x, z,
            tree ? .8 : 1.1,
            tree ? .8 : 1.1,
            tree ? 55 : 15,
            tree ? 0x985424 : 0x527d39,
            tree ? 3 : .7
        );
    }

    // Забор

    if (random() > .35) {
        for (let i = 0; i < 6; i++) {
            addObject(
                "fence",
                x0 + 11 + i * 2,
                z0 + 29,
                1.9, .22, 25, 0x946944, 1.1
            );
        }
    }

    addObject("lamp",x0+8.65,z0+10,.32,.32,75,0x655f59,5);
    if(cx===0&&cz===-1)addObject("bus",1.58,-6,2.4,7.8,500,0xb74925,2.6);
    if((cx===4&&cz===-3)||(cx===2&&cz===-5))
        addObject("mast",x0+9.4,z0+5,2,2,700,0xc43120,12);
    for(let i=0;i<9;i++){
        const x=x0+10+detail()*20,z=z0+10+detail()*20;
        if(Math.abs(x-centerX)<8 && Math.abs(z-centerZ)<8)continue;
        if(placed.some(o=>Math.hypot(x-o.x,z-o.z)<2))continue;
        addObject(i%2?"pine":"tree",x,z,.66,.66,65,0xac591d,4);
    }

    // Припаркованные автомобили

    let carRoll = random();
    let carColor = carColors[
        Math.floor(random() * carColors.length)
    ];

    if (carRoll < .52 &&
        !generatedCars.has(key) &&
        !(cx === 0 && cz === 0)) {

        createCar(
            x0 + 1.7,
            z0 + 16,
            carColor,
            random() > .5 ? 0 : Math.PI
        );

        generatedCars.add(key);
    }

    rebuildChunk(chunk);
}

function rebuildChunk(chunk) {
    const batch = chunk.batch;
    batch.begin();

    for (const g of chunk.ground) batch.box(...g);

    for (const o of chunk.objects) {
        const {x, z, w, d, color, height} = o;

        if(o.type==="bus"){
            const part=(dx,y,dz,a,b,c,col)=>batch.box(x+dx,y,z+dz,a,b,c,col);
            part(0,.94,0,2.4,1.15,7.8,0xb74925);
            part(0,1.46,0,2.43,.25,7.84,0xecd699);
            part(0,2,0,2.3,.96,7.72,0x25363d);
            part(0,2.55,0,2.46,.21,7.9,0xcbbb95);
            for(let i=-3;i<=3;i++)
                part(0,2,i*1.25,2.4,1,.1,0xd4bc83);
            for(const side of [-1,1]){
                for(const axle of [-2.5,2.5]){
                    part(side*1.13,.49,axle,.36,.95,.95,0x201e1c);
                    part(side*1.29,.49,axle,.12,.42,.42,0x696657);
                }
                part(side*.91,.86,3.94,.37,.22,.07,0xf6c769);
                part(0,.44,side*3.96,2.47,.24,.14,0x424139);
                part(0,2.72,side*1.8,1.4,.15,1,0x897f69);
            }
            part(0,.91,3.94,1.2,.46,.08,0x292b27);
            for(let i=0;i<4;i++)part(0,.76+i*.1,4,1.2,.04,.05,0x959381);
        }
        else if(o.type==="mast"){
            for(let j=0;j<8;j++){
                const r=1-j*.1, col=j%2 ? 0xeee0bf : 0xb43222;
                batch.box(x,1.5*j+.1,z,r*2,.14,r*2,col);
                for(const a of [-1,1])for(const b of [-1,1])
                    batch.box(x+a*(r-.1),1.5*j+.8,z+b*(r-.1),.16,1.5,.16,col);
            }
            batch.box(x,12.2,z,.36,.42,.36,0xff3d22);
        }
        else if(o.type==="lamp"){
            batch.box(x,2.4,z,.15,4.8,.15,0x49453f);
            batch.box(x,.45,z,.34,.9,.34,0x746e5f);
            batch.box(x-.8,4.8,z,1.76,.11,.14,0x434340);
            batch.box(x-1.6,4.7,z,.88,.26,.4,0x343432);
            batch.box(x-1.6,4.55,z,.76,.11,.34,0xffd272);
        }
        else if(o.type==="pine"){
            batch.box(x,1.7,z,.48,3.4,.48,0x513327);
            for(let j=0;j<5;j++){
                const size=2.8-j*.52;
                batch.box(x,1.65+j*.84,z,size,.99,size,[0x253e2b,0x304e32,0x375733,0x45653a,0x526d3e][j]);
            }
        }
        else if (o.type === "tree") {

            batch.box(x, 1, z, .65, 2, .65, 0x6d492e);
            batch.box(x, 2.35, z, 2.4, 1.4, 2.4, color);
            batch.box(x, 3.2, z, 1.65, 1, 1.65, 0xc47b23);
            batch.box(x, 3.85, z, .9, .5, .9, 0xe3aa38);
        }

        else if (o.type === "bush") {
            batch.box(x, .4, z, 1.4, .75, 1.2, color);
            batch.box(x, .85, z, .85, .35, .8, 0x6b9346);
        }

        else if (o.type === "wall") {
            let damaged = o.hp < o.maxHp * .5;

            batch.box(
                x, height / 2, z,
                w, height, d,
                damaged ? 0x78695e : color
            );

            batch.box(
                x, height + .09, z,
                w + .05, .18, d + .05,
                0x66574c
            );

            batch.box(
                x, .27, z,
                w + .03, .4, d + .03,
                0x756f65
            );

            if (damaged) {
                batch.box(
                    x, 1.3, z,
                    w + .07, .18, d + .07,
                    0x463d37
                );
            }
        }

        else if (o.type === "crate") {
            batch.box(x, .55, z, w, 1.1, d, color);

            batch.box(
                x, .55, z,
                w + .04, .16, d + .04,
                0x5f4229
            );

            batch.box(
                x, 1.12, z,
                .2, .08, d,
                0xc38d58
            );
        }

        else if (o.type === "fence") {
            batch.box(x, .55, z, .2, 1.1, .22, color);
            batch.box(x, .8, z, w, .18, .22, color);
            batch.box(x, .35, z, w, .18, .22, color);
        }
    }

    batch.end();
    chunk.dirty = false;
}

let lastCX = Infinity;
let lastCZ = Infinity;

function updateWorld() {
    let cx = Math.floor(player.x / CHUNK);
    let cz = Math.floor(player.z / CHUNK);

    if (cx !== lastCX || cz !== lastCZ) {
        lastCX = cx;
        lastCZ = cz;

        for (let x = cx - 1; x <= cx + 1; x++) {
            for (let z = cz - 1; z <= cz + 1; z++) {
                const key = x + "," + z;

                if (!chunks.has(key)) createChunk(x, z);
            }
        }

        for (const [key, chunk] of chunks) {
            let x = Math.floor(chunk.x0 / CHUNK);
            let z = Math.floor(chunk.z0 / CHUNK);

            if (Math.abs(x - cx) > 1 ||
                Math.abs(z - cz) > 1) {

                chunk.batch.dispose();
                chunks.delete(key);
            }
        }

        drops = drops.filter(d =>
            !d.id || dist(player, d) < 85
        );
    }

    for (const chunk of chunks.values()) {
        if (chunk.dirty) rebuildChunk(chunk);
    }
}

// Столкновения

function obstacleAt(x, z, radius = .4) {
    let minX = Math.floor((x - radius - 1.2) / CHUNK);
    let maxX = Math.floor((x + radius + 1.2) / CHUNK);

    let minZ = Math.floor((z - radius - 1.2) / CHUNK);
    let maxZ = Math.floor((z + radius + 1.2) / CHUNK);

    for (let cx = minX; cx <= maxX; cx++) {
        for (let cz = minZ; cz <= maxZ; cz++) {
            let chunk = chunks.get(cx + "," + cz);

            if (!chunk) continue;

            for (const o of chunk.objects) {
                if (o.hp <= 0) continue;

                const dx = Math.max(
                    Math.abs(x - o.x) - o.w / 2, 0
                );

                const dz = Math.max(
                    Math.abs(z - o.z) - o.d / 2, 0
                );

                if (dx * dx + dz * dz < radius * radius)
                    return o;
            }
        }
    }

    return null;
}

function moveEntity(entity, dx, dz, radius) {
    let hit = null;

    let wall = obstacleAt(entity.x + dx, entity.z, radius);

    if (!wall) entity.x += dx;
    else hit = wall;

    wall = obstacleAt(entity.x, entity.z + dz, radius);

    if (!wall) entity.z += dz;
    else hit = wall;

    return hit;
}

function damageObject(o, amount) {
    if (!o || o.hp <= 0) return;

    o.hp -= amount;
    o.chunk.dirty = true;

    burst(o.x, .9, o.z, o.color, 3, 2);

    if (o.hp > 0) return;

    destroyed.add(o.id);

    let index = o.chunk.objects.indexOf(o);

    if (index !== -1)
        o.chunk.objects.splice(index, 1);

    burst(o.x, 1, o.z, o.color, 18, 5);

    sound(85, .14, .07);

    if (o.type === "crate" && Math.random() < .78) {
        drops.push({
            x: o.x,
            z: o.z,
            type: Math.random() > .35 ? "ammo" : "med",
            life: 65
        });
    }
}

// Частицы

function burst(x, y, z, color, count, speed) {
    for (let i = 0; i < count; i++) {
        if (particles.length >= 450) break;

        particles.push({
            x, y, z,
            vx: rand(-speed, speed),
            vz: rand(-speed, speed),
            vy: rand(1, speed + 1),
            color,
            size: rand(.07, .23),
            life: rand(.3, .9)
        });
    }
}

function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i];

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        p.vy -= 13 * dt;
        p.life -= dt;

        if (p.y < .08) {
            p.y = .08;
            p.vy *= -.28;
            p.vx *= .65;
            p.vz *= .65;
        }

        if (p.life <= 0) particles.splice(i, 1);
    }

    tracers = tracers.filter(t => {
        t.life -= dt;
        return t.life > 0;
    });
}

// Игрок

function updatePlayer(dt) {
    player.invincible = Math.max(0, player.invincible - dt);

    if (player.car) {
        updateDriving(dt);
        return;
    }

    let dx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    let dz = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0);

    const len = Math.hypot(dx, dz);

    player.moving = len > 0;

    if (len > 0) {
        dx /= len;
        dz /= len;
    }

    const running = (keys.ShiftLeft || keys.ShiftRight)
        && player.stamina > 1 && player.moving;

    let speed = running ? 8 : 4.7;

    if (running) player.stamina -= dt * 22;
    else player.stamina += dt * 14;

    player.stamina = clamp(player.stamina, 0, 100);

    if (player.moving) {
        player.step += dt * (running ? 14 : 9);

        moveEntity(
            player,
            dx * speed * dt,
            dz * speed * dt,
            .38
        );
    }

    raycaster.setFromCamera({
        x: mouse.x / innerWidth * 2 - 1,
        y: -(mouse.y / innerHeight) * 2 + 1
    }, camera);

    if (raycaster.ray.intersectPlane(aimPlane, aimPoint)) {
        player.angle = Math.atan2(
            aimPoint.x - player.x,
            aimPoint.z - player.z
        );
    }

    shootCD -= dt;

    if (reloadTime > 0) {
        reloadTime -= dt;

        if (reloadTime <= 0) {
            let w = weapons[currentWeapon];
            let n = Math.min(w.mag - w.ammo, w.reserve);

            w.ammo += n;
            w.reserve -= n;

            sound(600, .08, .04);
        }
    }

    if (mouseDown && shootCD <= 0 && reloadTime <= 0)
        shoot();
}

function hurtPlayer(amount) {
    if (player.invincible > 0) return;

    player.hp -= amount;
    player.invincible = .43;

    damageFlash = .7;
    shake = .22;

    sound(120, .16, .1, "sawtooth");

    if (player.hp <= 0) {
        player.hp = 0;
        gameOver();
    }
}

function heal() {
    if (player.meds <= 0) {
        notify("НЕТ АПТЕЧЕК");
        return;
    }

    if (player.hp >= 100) return;

    player.meds--;
    player.hp = Math.min(100, player.hp + 45);

    notify("+45 ЗДОРОВЬЯ");
    sound(850, .2, .05, "sine");
}

function reload() {
    const w = weapons[currentWeapon];

    if (reloadTime > 0 ||
        w.ammo >= w.mag ||
        w.reserve <= 0) return;

    reloadTime = w.reload;
    sound(330, .14, .05);
}

// Стрельба и попадания

function shoot() {
    const w = weapons[currentWeapon];

    if (w.ammo <= 0) {
        reload();
        return;
    }

    w.ammo--;
    shootCD = w.delay;

    shake = currentWeapon === 2 ? .22 : .09;

    noise(currentWeapon === 2 ? .28 : .13, .25);
    sound(currentWeapon === 2 ? 120 : 210, .12, .1);

    const muzzleX = player.x + Math.sin(player.angle) * .8;
    const muzzleZ = player.z + Math.cos(player.angle) * .8;

    burst(muzzleX, 1.15, muzzleZ, 0xffcb50, 4, 2);

    for (let i = 0; i < w.pellets; i++) {
        let a = player.angle + rand(-w.spread, w.spread);

        const vx = Math.sin(a);
        const vz = Math.cos(a);

        let range = currentWeapon === 2 ? 17 : 30;

        let nearest = range;
        let target = null;
        let wall = null;

        // Пересечение луча с зомби

        for (const zombie of zombies) {
            if (zombie.hp <= 0) continue;

            let dx = zombie.x - player.x;
            let dz = zombie.z - player.z;

            let along = dx * vx + dz * vz;

            if (along < 0 || along > nearest) continue;

            const side = Math.abs(dx * vz - dz * vx);

            if (side < zombie.radius + .12) {
                nearest = along;
                target = zombie;
            }
        }

        // Проверка препятствий

        for (let t = .35; t < nearest; t += .19) {
            let x = player.x + vx * t;
            let z = player.z + vz * t;

            const o = obstacleAt(x, z, .055);

            if (o) {
                wall = o;
                nearest = t;
                target = null;
                break;
            }
        }

        if (target) {
            target.hp -= w.damage;
            target.flash = .11;

            target.kx += vx * 1.4;
            target.kz += vz * 1.4;

            burst(
                target.x, 1, target.z,
                0x9f3030, 5, 2
            );

            if (target.hp <= 0) killZombie(target);
        }

        if (wall) damageObject(wall, w.damage * .82);

        tracers.push({
            x: player.x + vx * nearest / 2,
            z: player.z + vz * nearest / 2,
            angle: a,
            length: nearest,
            life: .055
        });
    }

    if (w.ammo === 0) reload();
}

// Машины

function nearestCar() {
    let best = null;
    let distance = 3.4;

    for (const car of cars) {
        let d = dist(player, car);

        if (car.hp > 0 && d < distance) {
            best = car;
            distance = d;
        }
    }

    return best;
}

function toggleCar() {
    if (player.car) {
        let car = player.car;

        for (let i = 0; i < 12; i++) {
            let a = car.angle + Math.PI / 2 + i * Math.PI / 6;
            let x = car.x + Math.sin(a) * 2.1;
            let z = car.z + Math.cos(a) * 2.1;

            if (!obstacleAt(x, z, .4)) {
                player.x = x;
                player.z = z;

                player.car = null;
                car.speed *= .25;
                player.invincible = .7;

                sound(180, .12);
                return;
            }
        }

        notify("НЕТ МЕСТА ДЛЯ ВЫХОДА");
        return;
    }

    let car = nearestCar();

    if (car) {
        player.car = car;
        player.x=car.x; player.z=car.z;
        reloadTime = 0;
        mouseDown = false;

        sound(95, .45, .12, "sawtooth");

        notify("WASD — ЕХАТЬ · ПРОБЕЛ — ТОРМОЗ");
    }
}

function updateDriving(dt) {
    let car = player.car;

    if (!car) return;

    let throttle = (keys.KeyW ? 1 : 0)
        - (keys.KeyS ? 1 : 0);

    let steer = (keys.KeyA ? 1 : 0)
        - (keys.KeyD ? 1 : 0);

    car.speed += throttle * 16 * dt;

    if (!throttle) car.speed *= Math.exp(-1.25 * dt);

    if (keys.Space) car.speed *= Math.exp(-4.5 * dt);

    car.speed = clamp(car.speed, -10, 25);

    let turn = Math.min(1, Math.abs(car.speed) / 4);

    car.angle += steer * turn * dt * 2.15
        * Math.sign(car.speed || 1);

    const grip = keys.Space ? 2.1 : [8,5,3.8,8,4.5][weatherIndex];

    const targetVX = Math.sin(car.angle) * car.speed;
    const targetVZ = Math.cos(car.angle) * car.speed;

    car.vx += (targetVX - car.vx) * Math.min(1, dt * grip);
    car.vz += (targetVZ - car.vz) * Math.min(1, dt * grip);

    car.hitCD -= dt;

    let impactSpeed = Math.abs(car.speed);

    let hit = moveEntity(
        car,
        car.vx * dt,
        car.vz * dt,
        1.05
    );

    if (hit && car.hitCD <= 0 && impactSpeed > 1) {
        damageObject(hit, impactSpeed * 9);

        car.hp -= Math.max(1, impactSpeed * .43);
        car.speed *= hit.hp <= 0 ? .72 : -.15;

        car.vx *= .25;
        car.vz *= .25;

        car.hitCD = .22;
        shake = .28;

        noise(.18, .15);
    }

    for (const z of zombies) {
        if (z.hp <= 0) continue;

        if (Math.hypot(z.x - car.x, z.z - car.z) < 1.65
            && impactSpeed > 3.5) {

            z.hp -= impactSpeed * 17;

            z.kx = car.vx;
            z.kz = car.vz;

            burst(z.x, .7, z.z, 0x8d2828, 10, 4);

            if (z.hp <= 0) killZombie(z);

            car.speed *= .96;
        }
    }

    if (Math.abs(car.speed) > 8 && Math.random() < .3) {
        burst(
            car.x - Math.sin(car.angle) * 1.7,
            .15,
            car.z - Math.cos(car.angle) * 1.7,
            0x837e71,
            1, 1
        );
    }

    player.x = car.x;
    player.z = car.z;
    player.angle = car.angle;

    if (car.hp <= 0) explodeCar(car);
}

function explodeCar(car) {
    if (car.exploded) return;

    car.exploded = true;
    car.hp = 0;
    car.speed = 0;

    burst(car.x, .8, car.z, 0xff7722, 55, 8);
    burst(car.x, 1, car.z, 0x343434, 35, 6);

    noise(.7, .5);
    sound(80, .5, .17, "sawtooth");

    shake = .6;

    if (player.car === car) {
        player.car = null;
        player.invincible = 0;
        hurtPlayer(25);
        player.invincible = 1;
    }

    for (const z of zombies) {
        if (z.hp > 0 && dist(z, car) < 5) {
            z.hp = 0;
            killZombie(z);
        }
    }

    for (const chunk of chunks.values()) {
        for (const o of [...chunk.objects]) {
            if (dist(o, car) < 4)
                damageObject(o, 120);
        }
    }

    notify("МАШИНА УНИЧТОЖЕНА");
}

// Зомби

function spawnZombie() {
    let x, z;

    for (let attempt = 0; attempt < 12; attempt++) {
        let a = rand(0, Math.PI * 2);
        let r = rand(19, 28);

        x = player.x + Math.sin(a) * r;
        z = player.z + Math.cos(a) * r;

        if (!obstacleAt(x, z, .5)) break;
    }

    if (obstacleAt(x, z, .5)) return;

    let roll = Math.random();

    let type = "normal";

    if (wave >= 2 && roll < .22) type = "runner";
    if (wave >= 3 && roll > .86) type = "tank";

    const tank = type === "tank";
    const runner = type === "runner";

    zombies.push({
        x, z,
        type,
        hp: tank ? 210 + wave * 8 : runner ? 46 : 65 + wave * 4,

        speed: (tank ? 1.15 : runner ? 4.1 : rand(1.35, 2.15))
            + Math.min(wave * .08, 1.5),

        radius: tank ? .66 : .4,
        angle: 0,
        attack: rand(0, .6),
        step: rand(0, 6),
        flash: 0,
        kx: 0,
        kz: 0,
        dead: false
    });
}

function killZombie(z) {
    if (z.dead) return;

    z.dead = true;
    z.hp = 0;
    kills++;

    burst(z.x, .8, z.z, 0x80312c, 13, 4);
    burst(z.x, 1.2, z.z, 0x6d8d4d, 8, 3);

    if (Math.random() < .23) {
        drops.push({
            x: z.x,
            z: z.z,
            type: Math.random() < .28 ? "med" : "ammo",
            life: 45
        });
    }
}

function updateZombies(dt) {
    waveTime += dt;

    if (waveTime >= 45) {
        waveTime = 0;
        wave++;

        notify("ВОЛНА " + wave + " · ОРДА УСИЛИЛАСЬ");

        sound(90, .8, .09, "sawtooth");
    }

    let night = dayTime < 6 || dayTime > 20;

    spawnTime -= dt;

    let limit = Math.min(55, 13 + wave * 4 + (night ? 7 : 0));

    if (spawnTime <= 0 && zombies.length < limit) {
        spawnZombie();

        spawnTime = Math.max(
            .32,
            1.35 - wave * .08 - (night ? .25 : 0)
        );
    }

    for (let i = 0; i < zombies.length; i++) {
        let z = zombies[i];

        if (z.hp <= 0) continue;

        let dx = player.x - z.x;
        let dz = player.z - z.z;

        let d = Math.hypot(dx, dz) || .001;

        z.angle = Math.atan2(dx, dz);
        z.attack -= dt;
        z.flash -= dt;
        z.step += dt * (z.type === "runner" ? 12 : 6);

        let mx = dx / d;
        let mz = dz / d;

        // Зомби стараются не накладываться друг на друга

        for (let j = 0; j < zombies.length; j++) {
            if (i === j) continue;

            let other = zombies[j];

            let ox = z.x - other.x;
            let oz = z.z - other.z;

            let dd = ox * ox + oz * oz;

            if (dd > .0001 && dd < .85) {
                let factor = .35 / Math.sqrt(dd);

                mx += ox * factor;
                mz += oz * factor;
            }
        }

        let attackRange = player.car ? 1.85 : .95;

        if (d > attackRange) {
            let speed = z.speed * (night ? 1.16 : 1);

            let wall = moveEntity(
                z,
                (mx * speed + z.kx) * dt,
                (mz * speed + z.kz) * dt,
                z.radius
            );

            if (wall && z.attack <= 0) {
                damageObject(wall, z.type === "tank" ? 32 : 9);
                z.attack = .68;
            }
        }

        else if (z.attack <= 0) {
            if (player.car) {
                player.car.hp -= z.type === "tank" ? 12 : 5;

                if (player.car.hp <= 0)
                    explodeCar(player.car);
            }

            else {
                hurtPlayer(
                    z.type === "tank" ? 22 :
                    z.type === "runner" ? 8 : 11
                );
            }

            z.attack = 1;
        }

        z.kx *= Math.exp(-5 * dt);
        z.kz *= Math.exp(-5 * dt);
    }

    zombies = zombies.filter(
        z => z.hp > 0 && dist(z, player) < 48
    );
}

// Подбор предметов

function updateDrops(dt) {
    for (let i = drops.length - 1; i >= 0; i--) {
        let d = drops[i];
        d.life -= dt;

        if (d.life <= 0) {
            drops.splice(i, 1);
            continue;
        }

        if (dist(player, d) > 1.4) continue;

        if (d.type === "med") {
            player.meds++;
            notify("+1 АПТЕЧКА");
        }

        else {
            weapons[1].reserve += 30;
            weapons[2].reserve += 8;

            notify("+30 ПАТРОНОВ · +8 ДРОБИ");
        }

        if (d.id) collected.add(d.id);

        sound(890, .1, .05, "sine");
        drops.splice(i, 1);
    }
}

// Погода и время

const weatherTypes = [
    {
        name: "ЯСНО",
        fog: .008,
        light: 1,
        color: 0x92bfd4
    },
    {
        name: "ДОЖДЬ",
        fog: .018,
        light: .72,
        color: 0x778b99
    },
    {
        name: "СНЕГ",
        fog: .019,
        light: .88,
        color: 0xc4d2d8
    },
    {
        name: "ТУМАН",
        fog: .032,
        light: .8,
        color: 0x9ba9a6
    },
    {
        name: "ГРОЗА",
        fog: .021,
        light: .56,
        color: 0x546276
    }
];

let weatherIndex = 0;
let weatherTime = 55;
let lightning = 0;

const weatherParticles = [];

for (let i = 0; i < 650; i++) {
    weatherParticles.push({
        x: rand(-27, 27),
        y: rand(0, 19),
        z: rand(-25, 25)
    });
}

function changeWeather(index) {
    weatherIndex = index;
    weatherTime = rand(45, 95);

    notify("ПОГОДА: " + weatherTypes[index].name);
}

function updateWeather(dt) {
    weatherTime -= dt;

    if (weatherTime <= 0) {
        changeWeather(
            Math.floor(Math.random() * weatherTypes.length)
        );
    }

    dayTime = (dayTime + dt * .065) % 24;

    const weather = weatherTypes[weatherIndex];

    const daylight = clamp(
        Math.sin((dayTime - 6) / 24 * Math.PI * 2) * 1.4,
        .08, 1
    );

    lightning = Math.max(0, lightning - dt * 4);

    if (weatherIndex === 4 && Math.random() < dt * .1) {
        lightning = 1;

        noise(.95, .18);
        sound(65, .65, .1, "sawtooth");
    }

    ambient.intensity =
        .52 + daylight * weather.light * 1.35
        + lightning * 2;

    sun.intensity =
        daylight * weather.light * 2.2
        + lightning * 3;

    sun.position.set(
        player.x+Math.cos(dayTime / 24 * Math.PI * 2) * 35,
        24,
        player.z-18
    );

    sun.target.position.set(player.x,0,player.z);
    const sky = new THREE.Color(weather.color);

    sky.multiplyScalar(
        .12 + daylight * .88 + lightning * .6
    );

    scene.background.copy(sky);
    scene.fog.color.copy(sky);

    scene.fog.density = weather.fog;

    if (weatherIndex === 1 ||
        weatherIndex === 2 ||
        weatherIndex === 4) {

        const snow = weatherIndex === 2;

        for (let p of weatherParticles) {
            p.y -= dt * (snow ? 2.7 : 20);
            p.x += dt * (snow ? .7 : 3.5);

            if (p.y < 0) {
                p.y = rand(15, 20);
                p.x = rand(-27, 27);
                p.z = rand(-25, 25);
            }

            if (p.x > 27) p.x = -27;
        }
    }
}

// Модели Voxel Art

function localBox(
    entity, lx, y, lz,
    w, h, d, color, scale = 1
) {
    let a = entity.angle || 0;
    let c = Math.cos(a);
    let s = Math.sin(a);

    dynamic.box(
        entity.x + (lx * c + lz * s) * scale,
        y * scale,
        entity.z + (-lx * s + lz * c) * scale,
        w * scale,
        h * scale,
        d * scale,
        color,
        a
    );
}

function drawPerson(e, zombie = false) {
    let tank = e.type === "tank";
    let runner = e.type === "runner";

    let scale = tank ? 1.35 : runner ? .9 : 1;

    const skin = zombie
        ? (e.flash > 0 ? 0xffeeee : tank ? 0x738347 : 0x7fa45b)
        : 0xe7ae7b;

    const shirt = zombie
        ? (tank ? 0x6e3e3c : runner ? 0x9b653c : 0x465b54)
        : 0x70683b;

    const pants = zombie ? 0x393e44 : 0x27364b;

    let walk = zombie || e.moving
        ? Math.sin(e.step) * .13 : 0;

    const b = (x, y, z, w, h, d, color) =>
        localBox(e, x, y, z, w, h, d, color, scale);

    // Тень

    b(0, .075, .05, .92, .025, .62, 0x354734);

    // Ноги

    b(-.17, .38, walk, .26, .6, .29, pants);
    b(.17, .38, -walk, .26, .6, .29, pants);

    b(-.17, .13, walk + .06, .29, .2, .42, 0x242826);
    b(.17, .13, -walk + .06, .29, .2, .42, 0x242826);

    // Торс

    b(0, .94, 0, .71, .72, .42, shirt);

    // Голова

    b(0, 1.58, 0, .59, .57, .55, skin);

    // Глаза

    b(-.145, 1.59, .282, .09, .09, .045,
        zombie ? 0xff3b32 : 0x252b32);

    b(.145, 1.59, .282, .09, .09, .045,
        zombie ? 0xff3b32 : 0x252b32);

    if (zombie) {
        b(-.42, 1.04, .33, .19, .21, .8, skin);
        b(.42, 1.04, .33, .19, .21, .8, skin);

        b(.13, .97, .22, .19, .24, .04, 0x7c3028);
        b(0, 1.84, -.03, .55, .12, .45, 0x384830);
    }

    else {
        // Каска, бронежилет и рюкзак

        b(0, 1.85, 0, .66, .22, .62, 0x36483b);
        b(0, 1.76, .25, .67, .1, .32, 0x485d42);
        b(0, .98, .22, .57, .56, .13, 0x435243);
        b(0, .96, -.28, .59, .65, .27, 0x685036);

        b(-.37, 1.03, .23, .2, .21, .55, shirt);
        b(.37, 1.03, .23, .2, .21, .55, shirt);

        b(-.29, 1.04, .53, .18, .2, .22, skin);
        b(.29, 1.04, .53, .18, .2, .22, skin);

        const w = weapons[currentWeapon];

        let length = currentWeapon === 0 ? .55 : 1.05;

        b(.18, 1.13, .65, .19, .19, length, w.color);

        b(.18, 1.13, .65 + length / 2,
            .12, .12, .18, 0x1c2224);

        if (currentWeapon === 1) {
            b(.18, .95, .69, .16, .32, .2, 0x262d29);
        }
    }
}

function drawCar(car) {
    let broken = car.hp <= 0;
    let color = broken ? 0x383433 : car.color;

    const b = (x, y, z, w, h, d, col) =>
        localBox(car, x, y, z, w, h, d, col);

    // Тень

    b(0, .07, 0, 2.2, .04, 4.3, 0x303637);

    // Кузов

    b(0, .63, 0, 1.98, .68, 3.9, color);
    b(0, .91, .36, 1.92, .2, 3.28, color);

    if (!broken) {
        b(0, 1.27, -.22, 1.75, .72, 2.1, 0x344957);
        b(0, 1.68, -.22, 1.8, .18, 2.17, color);

        // Стойки

        for (let x of [-.83, .83]) {
            for (let z of [-1.17, .73]) {
                b(x, 1.3, z, .14, .73, .14, color);
            }
        }
    }

    // Бамперы

    b(0, .43, 1.99, 2, .22, .15, 0x7d8588);
    b(0, .43, -1.99, 2, .22, .15, 0x7d8588);

    // Колёса

    for (let x of [-1, 1]) {
        for (let z of [-1.3, 1.3]) {
            b(x, .4, z, .38, .75, .75, 0x202326);
            b(x * 1.13, .4, z, .16, .36, .36, 0x858887);
        }

        // Фары

        b(x * .65, .76, 1.97,
            .43, .2, .08,
            broken ? 0x505050 : 0xffeda8);

        b(x * .65, .74, -1.97,
            .4, .17, .08,
            broken ? 0x505050 : 0xb92325);
    }

    if (player.car === car && (dayTime < 7 || dayTime > 19)) {
        for (let side of [-1, 1]) {
            for (let i = 1; i < 6; i++) {
                b(
                    side * .58,
                    .105,
                    2 + i * .8,
                    .65 + i * .15,
                    .025,
                    .74,
                    0xb5ab77
                );
            }
        }
    }
}

function renderModels() {
    dynamic.begin();
    beacon();

    if (!player.car) drawPerson(player);

    for (const z of zombies) {
        if (z.hp > 0) drawPerson(z, true);
    }

    for (const car of cars) {
        if (dist(car, player) < 48) drawCar(car);
    }

    for (const drop of drops) {
        if (dist(drop, player) > 36) continue;

        let y = .48 + Math.sin(elapsed * 3 + drop.x) * .1;

        if (drop.type === "med") {
            dynamic.box(
                drop.x, y, drop.z,
                .65, .48, .53, 0xeeeeea
            );

            dynamic.box(
                drop.x, y + .26, drop.z,
                .42, .05, .13, 0xe63838
            );

            dynamic.box(
                drop.x, y + .27, drop.z,
                .13, .05, .42, 0xe63838
            );
        }

        else {
            dynamic.box(
                drop.x, y, drop.z,
                .7, .43, .55, 0x53613a
            );

            dynamic.box(
                drop.x, y + .22, drop.z,
                .5, .08, .34, 0xd7ac4b
            );
        }
    }

    for (const p of particles) {
        dynamic.box(
            p.x, p.y, p.z,
            p.size, p.size, p.size,
            p.color
        );
    }

    for (const t of tracers) {
        dynamic.box(
            t.x, 1.1, t.z,
            .035, .035, t.length,
            0xffdd72,
            t.angle
        );
    }

    if (weatherIndex === 1 ||
        weatherIndex === 2 ||
        weatherIndex === 4) {

        const snow = weatherIndex === 2;

        for (const p of weatherParticles) {
            dynamic.box(
                player.x + p.x,
                p.y,
                player.z + p.z,
                snow ? .105 : .035,
                snow ? .105 : .55,
                snow ? .105 : .035,
                snow ? 0xffffff : 0x9dc7e2
            );
        }
    }

    dynamic.end();
}

// Камера

function updateCamera(dt, instant = false) {
    const smooth = instant ? 1 : 1 - Math.exp(-9 * dt);

    let targetX = player.x;
    let targetZ = player.z;

    if (player.car) {
        targetX += player.car.vx * .18;
        targetZ += player.car.vz * .18;
    }

    let sx = rand(-shake, shake);
    let sz = rand(-shake, shake);

    camera.position.x +=
        (targetX + sx - camera.position.x) * smooth;

    camera.position.y = 26;

    camera.position.z +=
        (targetZ + 26 + sz - camera.position.z) * smooth;

    camera.lookAt(
        camera.position.x,
        0,
        camera.position.z - 26
    );

    let zoom = player.car ? .86 : 1.15;

    camera.zoom += (zoom - camera.zoom) * smooth;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    shake *= Math.exp(-9 * dt);
}

// Мини-карта

const map = $("map");
const ctx = map.getContext("2d");

function drawMap() {
    ctx.fillStyle = "#21342a";
    ctx.fillRect(0, 0, 160, 160);

    let scale = 2.1;

    const mx = x => 80 + (x - player.x) * scale;
    const mz = z => 80 + (z - player.z) * scale;

    for (const chunk of chunks.values()) {
        ctx.fillStyle = "#576064";

        ctx.fillRect(
            mx(chunk.x0),
            mz(chunk.z0),
            8 * scale,
            32 * scale
        );

        ctx.fillRect(
            mx(chunk.x0),
            mz(chunk.z0),
            32 * scale,
            8 * scale
        );

        for (const o of chunk.objects) {
            if (!["wall","tree","pine","bus"].includes(o.type)) continue;

            ctx.fillStyle = o.type === "wall"
                ? "#ad9d83" : "#416346";

            ctx.fillRect(
                mx(o.x - o.w / 2),
                mz(o.z - o.d / 2),
                Math.max(2, o.w * scale),
                Math.max(2, o.d * scale)
            );
        }
    }

    for (const car of cars) {
        if (car.hp <= 0 || dist(car, player) > 50) continue;

        ctx.fillStyle = "#67baff";
        ctx.fillRect(mx(car.x) - 2, mz(car.z) - 3, 5, 7);
    }

    for (const d of drops) {
        ctx.fillStyle = "#ffdf59";
        ctx.fillRect(mx(d.x) - 1, mz(d.z) - 1, 3, 3);
    }

    for (const z of zombies) {
        ctx.fillStyle = z.type === "tank" ? "#ff941d" : "#ff5252";
        ctx.fillRect(mx(z.x) - 2, mz(z.z) - 2, 4, 4);
    }

    ctx.save();
    ctx.translate(80, 80);
    ctx.rotate(-player.angle);

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.lineTo(-5, -5);
    ctx.lineTo(5, -5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    ctx.strokeStyle = "#a0b8a3";
    ctx.strokeRect(.5, .5, 159, 159);
}

// Интерфейс

function notify(text) {
    $("message").textContent = text;
    messageTime = 2.2;
}

function updateHUD(dt) {
    $("health").style.width = player.hp + "%";
    $("stamina").style.width = player.stamina + "%";

    $("hpText").textContent =
        "ЗДОРОВЬЕ " + Math.ceil(player.hp) + "/100";

    $("meds").textContent = "✚ Аптечки: " + player.meds;

    $("wave").textContent = "ВОЛНА " + wave;

    $("kills").textContent =
        "УБИТО: " + kills +
        " · " + Math.floor(elapsed / 60) + ":" +
        String(Math.floor(elapsed % 60)).padStart(2, "0");

    let w = weapons[currentWeapon];

    let hours = String(Math.floor(dayTime)).padStart(2, "0");
    let minutes = String(
        Math.floor(dayTime % 1 * 60)
    ).padStart(2, "0");

    $("worldInfo").innerHTML =
        hours + ":" + minutes + " · " +
        weatherTypes[weatherIndex].name +
        "<br>X: " + Math.floor(player.x) +
        " Z: " + Math.floor(player.z);

    if (player.car) {
        $("vehicleStats").style.display = "block";

        $("carHealth").style.width =
            Math.max(0, player.car.hp / player.car.maxHp * 100) + "%";

        $("weapon").textContent = "АВТОМОБИЛЬ";

        $("ammo").textContent =
            Math.round(Math.abs(player.car.speed) * 3.6)
            + " км/ч";

        $("reloadText").textContent = "ПРОБЕЛ — РУЧНИК";
        $("tip").textContent = "[E] ВЫЙТИ";
        $("crosshair").style.display = "none";
    }

    else {
        $("vehicleStats").style.display = "none";
        $("crosshair").style.display = "block";

        $("weapon").textContent =
            "[" + (currentWeapon + 1) + "] " + w.name;

        $("ammo").textContent =
            w.ammo + " / " +
            (w.reserve === Infinity ? "∞" : w.reserve);

        $("reloadText").textContent =
            reloadTime > 0
                ? "ПЕРЕЗАРЯДКА..."
                : w.ammo === 0 && w.reserve === 0
                ? "НЕТ ПАТРОНОВ"
                : "ЛКМ — ОГОНЬ";

        $("tip").textContent = nearestCar()
            ? "[E] СЕСТЬ В МАШИНУ" : "";
    }

    messageTime -= dt;

    if (messageTime <= 0)
        $("message").textContent = "";

    damageFlash = Math.max(0, damageFlash - dt * 2.1);

    $("damage").style.opacity = damageFlash;

    const g=goal();
    if(g){
        $("wave").textContent=g.place+" · "+Math.ceil(dist(player,g))+" м";
        $("kills").textContent="ГЛАВА "+(choices.length+1)+"   /   ВОЛНА "+wave+"   /   УБИТО "+kills;
        if(dist(player,g)<=3)$("tip").textContent="[Q] ВЫЙТИ НА СВЯЗЬ";
    }
    drawMap();
    marker();
}

// Меню

function startGame() {
    if (!audio) {
        try {
            const Audio = window.AudioContext ||
                window.webkitAudioContext;

            audio = new Audio();
        } catch(e) {}
    }

    if (audio) audio.resume();

    state = "playing";

    $("menu").style.display = "none";
    $("hud").style.display = "block";

    if (zombies.length === 0) {
        for (let i = 0; i < 8; i++) spawnZombie();
    }

    notify(goal()?.title || ending || "ВЫЖИВИ КАК МОЖНО ДОЛЬШЕ");
}

function gameOver() {
    state = "dead";
    mouseDown = false;

    record = Math.max(record, kills);

    try {
        localStorage.setItem("deadBlocksRecord", record);
    } catch(e) {}
    show("Вы погибли", "Волна " + wave + "   ·   Убито " + kills + "\nРекорд за одну жизнь — " + record,
        [["В главное меню", () => location.reload()]]);
}
