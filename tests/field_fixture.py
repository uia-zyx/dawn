"""Input-level solutions for the field devices used by Playwright regressions."""
import re

def tune_radio(panel, target):
    """Use only the receiver's four physical step buttons."""
    read = lambda: int(panel.locator("output").inner_text().replace(",",""))
    previous = current = read()
    while current != target:
        gap = target - current
        label = ("+1 МГц" if gap >= 10 else "−1 МГц" if gap <= -10
                 else "+0,1 МГц" if gap > 0 else "−0,1 МГц")
        panel.get_by_role("button", name=label, exact=True).click()
        current = read()
        assert previous != current, (target, previous, label)
        previous = current

def solve_radio(page, try_bad=False):
    panel = page.locator(".field-panel")
    meter = panel.locator("output")
    meter.wait_for()
    clue=panel.locator("p").first.inner_text()
    number=lambda s:int(s.replace(",",""))
    if "Диапазон поиска:" in clue:
        lo,hi=re.search(r"Диапазон поиска: (\d+,\d)–(\d+,\d)",clue).groups()
        for value in range(number(lo),number(hi)+1):
            tune_radio(panel,value)
            if panel.locator("meter").get_attribute("value")=="100": break
        assert panel.locator("meter").get_attribute("value")=="100"
    elif "Поправка журнала:" in clue:
        old,offset=re.search(r"старой наклейке: (\d+,\d) МГц. Поправка журнала: \+(\d+,\d)",clue).groups()
        value=number(old)+number(offset)
    else:
        expected=re.search(r"(\d+,\d) МГц",clue)
        assert expected,clue
        value=number(expected[1])
    if try_bad:
        tune_radio(panel,value-1)
        panel.get_by_role("button",name="Поймать сигнал").click()
        assert "Это не рабочий канал" in panel.locator("div[role=status]").inner_text()
    # The final tenths are entered with a real control action.
    tune_radio(panel,value-1)
    panel.get_by_role("button",name="+0,1 МГц",exact=True).click()
    assert meter.inner_text()==f"{value//10},{value%10}"
    panel.get_by_role("button",name="Поймать сигнал").click()
    if panel.count():
        prompt=panel.locator(".receiver p").inner_text()
        reply=next(name for fragment,name in [
            ("двумя короткими","Два коротких, затем пауза"),
            ("одним длинным","Один длинный"),
            ("тремя короткими","Три коротких без паузы"),
        ] if fragment in prompt)
        panel.get_by_role("button",name=reply,exact=True).click()
    panel.wait_for(state="hidden")

def solve_final(page):
    panel=page.locator(".field-panel")
    for label in ["Остановить автоповтор","Проверить вход","Открыть ручной режим","Подтвердить готовность"]:
        panel.get_by_role("button",name=label,exact=True).click()
    panel.wait_for(state="hidden")

def solve_post(page):
    panel=page.locator(".field-panel")
    panel.wait_for()
    label=panel.locator(".field-label").text_content()
    if label=="Связь":
        return solve_radio(page)
    if label=="Сверка улик":
        marker=re.search("метка «([^»]+)»",panel.locator("p").first.inner_text())
        assert marker
        for card in panel.locator(".field-evidence section").all():
            card.locator("button").click()
            if marker[1] in card.locator("p").inner_text():
                card.locator("input").check()
        panel.get_by_role("button",name="Сверить находки",exact=True).click()
    elif label=="Полевой пульт":
        tests=(
            ["Снять ярлык","Сверить журнал","Проверить целостность","Упаковать находку"],
            ["Сверить начало","Сверить дальний знак","Перенести огни к краю","Подтвердить проход"],
        )
        order=next(row for row in tests if panel.get_by_role("button",name=row[0],exact=True).count())
        for name in order:
            panel.get_by_role("button",name=name,exact=True).click()
    else:
        cells=panel.locator(".field-grid button").all()
        side=int(len(cells)**.5)
        route=[0]
        path={0:[]}
        for at in route:
            r,c=divmod(at,side)
            for x,y in [(r-1,c),(r+1,c),(r,c-1),(r,c+1)]:
                if 0<=x<side and 0<=y<side:
                    nxt=x*side+y
                    if nxt not in path and cells[nxt].get_attribute("data-blocked")!="true":
                        route.append(nxt)
                        path[nxt]=path[at]+[nxt]
        for j in path[len(cells)-1]:
            cells[j].click()
        panel.get_by_role("button",name="Подтвердить проход").click()
    panel.wait_for(state="hidden")
