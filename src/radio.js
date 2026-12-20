// Каждая точка передаёт фрагмент истории. Первый вариант помогает людям,
// второй оставляет игроку снабжение. Индексы решений сохраняются в журнале.
const route = [
 [4,-7,"Последний автобус","У разбитого автобуса","Водитель зажал рану ремнём. Рядом с ним фляга и рация. Сквозь треск слышен знакомый голос.\n\nАнна — «Не иди к северному мосту. Найди седьмую станцию».","Перевязать водителя","Взять воду и аптечку"],
 [19.5,-12.5,"Дом у старой дороги","Мастерская Семёныча","«У Анны был ключ от архива больницы. Заведи генератор, я смогу чинить машины для эвакуации».","Запустить мастерскую","Забрать запчасти"],
 [68,-60,"Город без людей","Приёмный покой","В журнале дежурств запись Анны. «Перевела остальных в подвал. Мира ждёт на станции». Из подвала стучат.","Вывести пациентов","Взять санитарную сумку"],
 [132,-92,"Чужие голоса","Станция № 7","Мира — «Слышишь второе эхо? Оно повторяет нас за секунду до передачи. Запитаем вышку и предупредим паромщика?»","Восстановить связь","Снять аккумулятор"],
 [132,4,"Дорога через болота","Переправа","На другом берегу мигает фонарь. Паромщик оставил лебёдку и две канистры. Горючего хватит на один рейс.","Вернуть паром","Забрать припасы"],
 [196,36,"Цена безопасности","Пост Льва","Лев — «Беженцы пришли за час до бури. Откроем ворота — придётся делиться последними запасами».","Открыть ворота","Оставить запас себе"],
 [228,100,"Белая ночь","Щитовая","Воздух пахнет озоном. Снег летит вверх. В эфире плачет ребёнок. Щит выдержит одну линию.","Дать свет в убежище","Запитать склад"],
 [100,100,"Выше облаков","Метеопост","Радист оставил карту подземного архива. Рядом с ним лежит проводник, обморозивший ноги.","Вызвать помощь","Взять паёк"],
 [36,164,"Под землёй","Вход в архив","Вера — «Под землёй нашли колонию, которая запоминает сигналы. Анна научилась подавлять её рост. Мне нужны записи».","Передать архив Вере","Спрятать архив"],
 [-60,164,"Последний эшелон","Стрелка депо","Диспетчер — «Локомотив готов. Зацепим вагон для посёлка или грузовую платформу? Решай, стрелки замерзают».","Отправить вагон","Загрузить припасы"],
 [-124,68,"Горизонт","КПП комплекса","Корин — «Остановишь передатчик — потеряешь формулу. Отдай мне коды, и я удержу поле». Мира просит проверить расчёты.","Проверить с Мирой","Довериться Корину"],
 [-124,-60,"То, что осталось","Лаборатория Анны","Анна снимает наушники. «Ты всё-таки нашёл меня. У нас десять минут питания. Я могу скопировать формулу или зажечь огни на путях».","Сохранить формулу","Осветить пути"],
 [-28,-124,"Перед рассветом","Сборный пункт","Из темноты одна за другой выходят машины. Лев собирает отряд для последнего рывка. Сирена приманит заражённых.","Позвать союзников","Идти одному"],
 [68,-156,"Мёртвый эфир","Центральный пульт","На дисплее пульсирует несущая частота. Анна ждёт у рубильника. Доступные каналы зависят от ваших прежних решений."]
].map(([x,z,title,place,text,yes,no])=>({x,z,title,place,text,yes,no}));

const endings = {
 "Новый рассвет":"Анна передаёт формулу Вере. В посёлках загораются маяки безопасной сети. В эфире впервые слышен смех.",
 "Последний поезд":"Диспетчер подтверждает отправку. Вы с Анной остались у путей, пока огни последнего вагона не скрылись за лесом.",
 "Тишина":"Питание отключено. Эхо исчезает вместе с частью архива. На рассвете Анна слышит птиц.",
 "Наследие":"Корин принимает управление. Вышки переходят на закрытую частоту. Отныне он выбирает, кому отвечать.",
 "Один среди мёртвых":"На вызов никто не ответил. Вы оставляете Анне ключ от бункера и уходите в пустой город."
};
let choices=[], ending="", survival=false, muted=false, shadows=true;
const goal=()=>survival || ending ? null : route[choices.length];
const slot="ds.save.1";
let saved;
try {
    saved=JSON.parse(localStorage.getItem(slot));
    muted=localStorage.getItem("ds.mute")==="true";
    shadows=localStorage.getItem("ds.shadows")!=="false";
} catch {}
function save(){
    if(player.hp<=0 || survival) return;
    try {
        localStorage.setItem(slot, JSON.stringify({
            player:{...player,car:cars.indexOf(player.car)},cars,choices,ending,
            weapons:weapons.map(w=>[w.ammo,w.reserve]),currentWeapon,
            elapsed,dayTime,kills,wave,waveTime,weatherIndex,weatherTime,
            generated:[...generatedCars],destroyed:[...destroyed],collected:[...collected],
            zombies,drops:drops.filter(d=>!d.id)
        }));
    } catch {notify("Сохранение недоступно")}
}
function restore(s){
    cars=s.cars;
    player={...s.player,car:cars[s.player.car]||null,invincible:2};
    ({choices,ending,currentWeapon,elapsed,dayTime,kills,wave,waveTime,weatherIndex,weatherTime,zombies,drops}=s);
    s.weapons.forEach(([a,r],i)=>{weapons[i].ammo=a;weapons[i].reserve=r??Infinity});
    s.generated.forEach(k=>generatedCars.add(k));
    s.destroyed.forEach(k=>destroyed.add(k));
    s.collected.forEach(k=>collected.add(k));
}
function show(title,body,buttons){
    mouseDown=false;
    for(const k in keys)keys[k]=false;
    $("heading").textContent=title;
    $("copy").textContent=body;
    $("actions").replaceChildren();
    for(const [label,action] of buttons){
        const b=document.createElement("button");
        b.textContent=label;
        b.onclick=()=>{$("modal").close();action()};
        $("actions").append(b);
    }
    $("modal").showModal();
}
const back=["Назад",()=>{}];
function settings(){
    show("Настройки","Изменения применяются сразу.",[
        ["Звук  ·  "+(muted?"выкл":"вкл"),()=>{
            muted=!muted;
            try{localStorage.setItem("ds.mute",muted)}catch{}
            settings()
        }],
        ["Тени  ·  "+(shadows?"вкл":"выкл"),()=>{
            shadows=!shadows;
            renderer.shadowMap.enabled=shadows;
            try{localStorage.setItem("ds.shadows",shadows)}catch{}
            settings()
        }],back
    ])
}
function help(){
    show("Управление","WASD   Ходьба или управление машиной\nShift  Бег      Пробел  Ручник\nМышь   Прицел   ЛКМ     Огонь\n1–3    Оружие   R       Перезарядка\nE      Машина   F       Аптечка\nQ      Связь    J       Журнал\nP      Погода   Esc     Пауза\n\nЖёлтый ромб ведёт к цели. Красные точки — заражённые, синие — машины. Ящики и стены можно разбить.",[back])
}
function pauseGame(){
    state="paused";
    mouseDown=false;
    save();
    $("menu").style.display="flex";
    $("hud").style.display="none";
    $("action").textContent="ПРОДОЛЖИТЬ";
    $("new").hidden=true;
    $("free").innerHTML="↩　ГЛАВНОЕ МЕНЮ";
    $("record").textContent=survival?"ПАУЗА  /  ВЫЖИВАНИЕ БЕЗ СОХРАНЕНИЯ":"ПАУЗА  /  "+(goal()?.title||ending);
}
function resumeGame(){
    state="playing";
    $("menu").style.display="none";
    $("hud").style.display="block";
}
function journal(){
    state="reading";
    const g=goal();
    show(g?.title||ending||"Выживание",
        (g?"Цель — "+g.place+" · "+Math.ceil(dist(player,g))+" м\nПодойдите к жёлтому маяку и нажмите Q.":endings[ending]||"Отбивайтесь от волн заражённых. В этом режиме прогресс кампании сохраняется отдельно.")+
        "\n\n"+choices.map((v,i)=>route[i].title+" — "+(v?route[i].yes:route[i].no)).slice(-4).join("\n"),
        [["Вернуться",resumeGame]]);
}
function finish(name){
    ending=name;
    save();
    journal();
}
function contact(){
    const g=goal();
    if(!g)return journal();
    if(dist(player,g)>3)return notify("Подойдите к маяку · "+Math.ceil(dist(player,g))+" м");
    state="reading";
    sound(540,.13);
    const n=choices.length;
    if(n===13){
        const support=choices.filter(Boolean).length;
        const options=["Тишина"];
        if(choices[8]&&choices[11]&&support>=7)options.push("Новый рассвет");
        if(choices[9]&&support>=4)options.push("Последний поезд");
        if(!choices[10])options.push("Наследие");
        if(support<4)options.push("Один среди мёртвых");
        return show(g.title,g.text,options.map(name=>[name,()=>finish(name)]));
    }
    function choose(yes){
        choices.push(yes);
        if(yes){
            player.hp=Math.min(100,player.hp+20);
            if(n===1)cars.forEach(c=>{if(c.hp>0)c.hp=c.maxHp});
        } else {
            player.meds++;
            weapons[1].reserve+=30;
        }
        if(n===3) changeWeather(4);
        if(n===6) changeWeather(2);
        if(n===12&&yes)for(let i=0;i<6;i++)spawnZombie();
        player.invincible=2;
        save();
        resumeGame();
        notify(yes?"Союзники оказали помощь · +20 к здоровью":"+1 аптечка · +30 патронов");
    }
    show((n+1)+" / "+g.title,g.text,[[g.yes,()=>choose(true)],[g.no,()=>choose(false)]])
}
function marker(){
    const g=goal();
    if(!g)return;
    const dx=g.x-player.x,dz=g.z-player.z;
    const k=Math.min(2.1,70/Math.max(1,Math.abs(dx),Math.abs(dz)));
    ctx.save();ctx.translate(80+dx*k,80+dz*k);ctx.rotate(Math.PI/4);
    ctx.fillStyle="#ffbe36";ctx.fillRect(-5,-5,10,10);
    ctx.strokeStyle="#181411";ctx.strokeRect(-5,-5,10,10);ctx.restore();
}
function beacon(){
    const g=goal();
    if(!g || dist(g,player)>38)return;
    const {x,z}=g;
    const gold=0xffbc28;
    for(let i=0;i<16;i++){
        const a=i*Math.PI/8;
        dynamic.box(x+1.6*Math.sin(a),.16,z+1.6*Math.cos(a),.46,.06,.12,gold,a);
    }
    dynamic.box(x,.46,z,1.3,.9,.7,0x443f32);
    dynamic.box(x,.73,z+.36,1,.2,.04,gold);
    dynamic.box(x-.48,1.52,z,.05,1.3,.05,0x333333);
    const y=2.7+.17*Math.sin(elapsed*3);
    for(let i=-3;i<=3;i++)dynamic.box(x,y+i*.14,z,.14*(4-Math.abs(i)),.15,.14*(4-Math.abs(i)),gold,elapsed);
}
function launch(load,free=false){
    survival=free;
    if(load)restore(saved);
    updateWorld();updateCamera(0,true);
    startGame();
    if(!free&&!load){save();journal();}
}
$("record").textContent="РЕКОРД ВЫЖИВАНИЯ　/　"+String(record).padStart(3,"0");
if(saved){
    $("new").hidden=false;
    $("action").textContent="ПРОДОЛЖИТЬ";
}
$("start").onclick=()=>state==="paused"?resumeGame():launch(!!saved);
$("new").onclick=()=>show("Новая игра","Начать с первой главы? Новое сохранение заменит предыдущее.",[["Начать заново",()=>launch(false)],back]);
$("free").onclick=()=>state==="paused"?location.reload():launch(false,true);
$("settings").onclick=settings;
$("help").onclick=help;
$("modal").oncancel=e=>{
    e.preventDefault();
    if(state==="reading")resumeGame();
    if(state!=="dead")$("modal").close();
};
addEventListener("pagehide",()=>{if(state==="playing"||state==="reading")save()});
renderer.shadowMap.enabled=shadows;
let autosave=0;
// Основной игровой цикл



let previous = performance.now();

function loop(now) {
    requestAnimationFrame(loop);

    let dt = Math.min(.04, (now - previous) / 1000);
    previous = now;

    if (state === "playing") {
        elapsed += dt;

        updateWeather(dt);
        updatePlayer(dt);
        updateWorld();

        updateZombies(dt);

        if (state !== "playing") return;

        updateDrops(dt);
        updateParticles(dt);

        updateCamera(dt);
        renderModels();
        updateHUD(dt);
        if((autosave+=dt)>=15){save();autosave=0}
        renderer.render(scene,camera);
    }


}

requestAnimationFrame(loop);

