"""(v0.075) 시험 도구용: 튜토리얼과 조작법 카드(v0.175)를 이미 본 브라우저처럼 (처음 한 번 저절로 나오는 것 없이 바로 메뉴로).
   쓰는 법: from seen import SEEN → b.new_context(locale='ko-KR', storage_state=SEEN, ...)"""
SEEN = {'cookies': [], 'origins': [{'origin': o, 'localStorage': [{'name': 'steerfone.tut', 'value': '1'}, {'name': 'steerfone.ctrlSeen', 'value': 'btn,tilt,manual'}]}
                                   for o in ('http://127.0.0.1:8000', 'http://localhost:8000')]}


def opt(page, sel, label):
    """(v0.170) 고르는 단추(.opt): 그 글이 나올 때까지 누름. 예: opt(pg, '#mSet .opt[data-k=gearbox]', '수동')"""
    for _ in range(8):
        t = page.evaluate(f'document.querySelector({sel!r}).querySelector("b").textContent')
        if t == label or t.startswith(label + ' ('):  # (v0.213 그래픽: '자동 (낮음)')
            return
        page.evaluate(f'document.querySelector({sel!r}).click()')
    raise AssertionError(f'{sel} 에 {label} 없음')

