"""Shared setup only for older regression tests; not part of gameplay."""

def raw_save(page):
    page.wait_for_function("!!localStorage.getItem('ds.save.2')")
    return page.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")

def start_at_bus(page,seed,load):
    """Load a legacy-shaped save so subsystem tests don't replay the episode."""
    page.fill(".seed input",seed)
    page.click("#start")
    s=raw_save(page)
    s.pop("episode",None)
    stop=s["waypoints"][0]
    s["player"].update(x=stop["x"],z=stop["z"]+11,car=-1)
    car=s["cars"][0]
    car.update(x=stop["x"]+3,z=stop["z"]+12,angle=0,color=0xcf4035)
    s["cars"]=[car]
    s["people"]=[]
    load(s)
    return s

def trigger_crash(page):
    page.fill(".seed input","dawn")
    page.click("#start")
    s=raw_save(page)
    s["episode"]["step"]=1
    s["player"].update(s["episodeWaypoints"][1])
    page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
    page.reload()
    page.click("#start")
    page.wait_for_selector("#hud")
    page.keyboard.press("q")
    page.get_by_role("button",name="Пойти домой",exact=True).click()
    page.wait_for_selector("#film")
