"""(v0.075) 시험 도구용: 튜토리얼을 이미 본 브라우저처럼 (처음 한 번 저절로 나오는 튜토리얼 없이 바로 메뉴로).
   쓰는 법: from seen import SEEN → b.new_context(storage_state=SEEN, ...)"""
SEEN = {'cookies': [], 'origins': [{'origin': o, 'localStorage': [{'name': 'steerfone.tut', 'value': '1'}]}
                                   for o in ('http://127.0.0.1:8000', 'http://localhost:8000')]}
