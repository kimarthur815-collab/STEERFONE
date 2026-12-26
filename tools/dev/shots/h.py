"""시험 도우미 (저장소 밖): 온라인 두 화면 열기"""
import os, sys, time, json
from playwright.sync_api import sync_playwright

PORT = os.environ.get('PORT', '8125')
BASE = f'http://127.0.0.1:{PORT}/index.html?peer=127.0.0.1:9000'
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-networking', '--disable-component-update',
        '--disable-sync', '--no-first-run', '--disable-default-apps', '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required']


def seen(extra=None):
    ls = {'steerfone.tut': '1', 'steerfone.ctrlSeen': 'btn,tilt,manual', 'steerfone.music': 'off', 'steerfone.ruleSeen': 'race,gp,surv'}
    ls.update(extra or {})
    return {'cookies': [], 'origins': [{'origin': f'http://127.0.0.1:{PORT}', 'localStorage': [{'name': k, 'value': v} for k, v in ls.items() if v is not None]}]}


def launch(p):
    return p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=ARGS)


def page(b, errs, name, ls=None, q='min', mp='desert', w=960, h=540, touch=False, extra=''):
    ctx = b.new_context(locale='ko-KR', storage_state=seen(ls), viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
    g = ctx.new_page()
    g.set_default_timeout(120000)
    g.route(lambda u: not (u.startswith('http://127.0.0.1') or u.startswith('data:') or u.startswith('blob:')), lambda r: r.abort())
    g.on('pageerror', lambda e: errs.append((name, str(e)[:300])))
    g.on('console', lambda m: m.type == 'error' and 'Failed to load' not in m.text and 'PeerJS' not in m.text and 'ERR_' not in m.text and 'wss://' not in m.text and errs.append((name, m.text[:300])))
    g.goto(f'{BASE}&q={q}&map={mp}{extra}', wait_until='domcontentloaded')
    g.wait_for_function("window.__sf && window.__sf.net && window.__sf.ready && (window.__sf.net.code)", timeout=180000)
    return g


def menu(g, mode=None):
    g.eval_on_selector('#lbMain .kb', 'b => b.click()')
    g.wait_for_function("window.__sf.mode === 'menu'")
    if mode:
        g.eval_on_selector(f'#mModes [data-v="{mode}"]', 'b => b.click()')


def st(g):
    return g.evaluate("(() => { const m = __sf.menu; return { mode: m.mode, laps: m.laps, level: m.level, rule: m.rule, gpn: m.gpn, aifill: m.aifill, car: m.car, role: __sf.online.role, screen: __sf.mode }; })()")


def shot(g, name):
    g.screenshot(path=f'/home/claude/work/{name}.jpg', type='jpeg', quality=85, timeout=200000)
