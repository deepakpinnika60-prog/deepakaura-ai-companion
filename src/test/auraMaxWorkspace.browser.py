"""Normal account entry and MAX regression. All signed-in data/provider responses are isolated fixtures, never real account or delivery evidence."""
import asyncio, os, json, base64, time
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright, expect
ROOT=Path('/tmp/browser/max-hard-checks')
ROOT.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=15000)
UID='00000000-0000-4000-8000-000000000001'
TID='00000000-0000-4000-8000-000000000002'
TASK={'id':TID,'goal':'Review a Telugu research email','status':'done','result':'# Research report\nVerified research draft.\n## Ready for your approval\n- EMAIL: owner@example.com | Telugu research review | Please review this draft.','plan':[],'log':[],'error':None,'created_at':'2026-12-25T08:00:00Z','updated_at':'2026-12-25T08:00:00Z','parent_id':None,'artifacts':[],'notes':[],'inputs':[],'suggestions':[],'repeat':None,'next_run_at':None,'share_id':None,'lease_until':None}
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  ctx=await browser.new_context(viewport={'width':1280,'height':1800},reduced_motion='reduce')
  page=await ctx.new_page(); errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  try:
   await page.goto('http://localhost:8080/max',wait_until='domcontentloaded')
   await expect(page.get_by_role('link',name='Continue with your AURA account',exact=True)).to_be_visible()
   for width,height in [(1280,1800),(890,582),(390,844)]:
    await page.set_viewport_size({'width':width,'height':height})
    await expect(page.get_by_role('link',name='Continue with your AURA account',exact=True)).to_be_visible()
    await expect(page.get_by_role('textbox',name='Task for MAX',exact=True)).to_have_count(0)
    assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
    await page.screenshot(path=str(ROOT/f'normal-entry-{width}.png'))
   await page.get_by_role('link',name='Continue with your AURA account',exact=True).click()
   await expect(page.get_by_role('heading',name='Sign in to AURA',exact=True)).to_be_visible()
   await expect(page.get_by_role('button',name='Sign in with Google',exact=True)).to_be_visible()
   await ctx.route('**/auth/v1/**',lambda route:route.fulfill(status=400,json={'error':'invalid_grant','error_description':'Controlled invalid credentials'}))
   await page.get_by_role('textbox',name='Email address',exact=True).fill('fixture@example.test')
   await page.get_by_role('button',name='Show password',exact=True).click()
   await page.get_by_role('textbox',name='Password',exact=True).fill('fixture-not-a-real-password')
   await page.get_by_role('button',name='Continue',exact=True).click()
   await expect(page.get_by_text('Controlled invalid credentials',exact=True)).to_be_visible()
   await expect(page.get_by_role('heading',name='Sign in to AURA',exact=True)).to_be_visible()
   await page.get_by_role('button',name='Sign up',exact=True).click()
   await expect(page.get_by_role('heading',name='Create your account',exact=True)).to_be_visible()
   await expect(page.get_by_role('button',name='Sign up with Google',exact=True)).to_be_visible()
   await page.get_by_role('textbox',name='Email address',exact=True).fill('fixture@example.test')
   await page.get_by_role('textbox',name='Password',exact=True).fill('fixture-not-a-real-password')
   await ctx.route('**/api/auth-otp',lambda route:route.fulfill(status=503,json={'error':'Controlled signup service unavailable'}))
   await page.get_by_role('button',name='Create account',exact=True).click()
   await expect(page.get_by_text('Controlled signup service unavailable',exact=True)).to_be_visible()
   await page.get_by_role('button',name='Sign in',exact=True).click()
   await expect(page.get_by_role('heading',name='Sign in to AURA',exact=True)).to_be_visible()
   print('PASS: signup entry and controlled login/signup failure remain usable; no account created')
   await page.goto('http://localhost:8080/access',wait_until='domcontentloaded')
   await expect(page.get_by_role('heading',name='Sign in to AURA',exact=True)).to_be_visible()
   assert page.url.rstrip('/')=='http://localhost:8080','legacy gate must redirect to account entry'
   for endpoint in ['/api/max','/api/max-workspace','/api/live-token']:
    response=await ctx.request.post('http://localhost:8080'+endpoint,data={})
    assert response.status==401,(endpoint,response.status)
   print('PASS: normal entry, legacy redirect and unsigned APIs on desktop/compact/phone; no live provider calls')
   # Separate controlled UI fixture. Every data/provider request is intercepted; fake token never leaves this sandbox.
   fixtures=await browser.new_context(viewport={'width':1280,'height':1800},reduced_motion='reduce')
   fp=await fixtures.new_page(); fp.on('pageerror',lambda e:errors.append(str(e)))
   calls=[]; history_bad=True
   async def rest(route):
    table=urlparse(route.request.url).path.split('/')[-1]
    if table=='max_tasks': data=[TASK]
    elif table=='max_sent_mail' and history_bad:
     await route.fulfill(status=503,json={'message':'Controlled history outage'}); return
    else:data=[]
    await route.fulfill(status=200,json=data)
   async def workspace(route): await route.fulfill(status=200,json={'records':[],'rules':[],'hasMore':False})
   async def api(route):
    body=route.request.post_data_json; calls.append(body)
    if body.get('action')=='google_run': await route.fulfill(status=502,json={'error':'Controlled lost provider reply','canFallback':False})
    else: await route.fulfill(status=400,json={'error':'Unexpected fixture action'})
   await fixtures.route('**/rest/v1/**',rest)
   await fixtures.route('**/auth/v1/**',lambda route:route.fulfill(status=200,json={'id':UID,'email':'fixture@example.com'}))
   await fixtures.route('**/api/max-workspace',workspace)
   await fixtures.route('**/api/max',api)
   await fp.goto('http://localhost:8080/',wait_until='domcontentloaded')
   host=urlparse(os.environ.get('VITE_SUPABASE_URL') or os.environ['SUPABASE_URL']).hostname
   key='sb-'+host.split('.')[0]+'-auth-token'
   enc=lambda x:base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
   exp=int(time.time())+7200
   token=enc({'alg':'HS256','typ':'JWT'})+'.'+enc({'sub':UID,'exp':exp,'aud':'authenticated','role':'authenticated'})+'.fixture-invalid-signature'
   session={'access_token':token,'refresh_token':'fixture-not-a-real-token','expires_at':exp,'expires_in':7200,'token_type':'bearer','user':{'id':UID,'email':'fixture@example.com','aud':'authenticated','role':'authenticated','app_metadata':{},'user_metadata':{},'created_at':'2026-12-25T00:00:00Z'}}
   await fp.evaluate('([key,value])=>localStorage.setItem(key,value)',[key,json.dumps(session)])
   await fp.goto('http://localhost:8080/max?task='+TID,wait_until='domcontentloaded')
   await expect(fp.get_by_role('button',name='Talk to MAX',exact=True)).to_be_visible()
   await fp.get_by_role('button',name='Talk to MAX',exact=True).click()
   await expect(fp.get_by_role('dialog')).to_be_visible()
   await fp.keyboard.press('Escape')
   await expect(fp.get_by_role('dialog')).to_have_count(0)
   for width,height in [(1280,1800),(890,582),(390,844)]:
    await fp.set_viewport_size({'width':width,'height':height})
    nav=fp.get_by_role('navigation',name='MAX navigation',exact=True).filter(visible=True)
    for name in ['Feed','Ideas','Goals','Library','Main chat']:
     await nav.get_by_role('link',name=name,exact=True).click()
     await expect(nav.get_by_role('link',name=name,exact=True)).to_have_attribute('aria-current','page')
    assert await fp.evaluate('document.documentElement.scrollWidth <= innerWidth'),'signed-in overflow'
   await fp.set_viewport_size({'width':1280,'height':1800})
   await fp.goto('http://localhost:8080/max?task='+TID,wait_until='domcontentloaded')
   queue=fp.get_by_role('region',name='Ready for your approval',exact=True)
   await expect(queue).to_be_visible()
   await expect(queue.get_by_role('alert')).to_contain_text('Sending is paused')
   await expect(queue.get_by_role('button',name='Approve & send',exact=True)).to_be_disabled()
   history_bad=False
   await queue.get_by_role('button',name='Retry email history',exact=True).click()
   await expect(queue.get_by_role('button',name='Approve & send',exact=True)).to_be_enabled()
   await queue.get_by_label('Email to owner@example.com',exact=True).fill('తెలుగు edited draft')
   await queue.get_by_role('button',name='Approve & send',exact=True).click()
   await expect(queue.get_by_role('alert')).to_contain_text("won't automatically send another copy")
   await expect(queue.get_by_role('button',name='Approve & send',exact=True)).to_have_count(0)
   assert len(calls)==1 and calls[0]['id']==TID and calls[0]['args']['body']=='తెలుగు edited draft', 'duplicate/incorrect send fixture'
   await fp.screenshot(path=str(ROOT/'approval-uncertain.png'))
   await fp.set_viewport_size({'width':390,'height':844})
   await expect(queue.get_by_role('alert')).to_be_visible()
   assert await fp.evaluate('document.documentElement.scrollWidth <= innerWidth'),'phone queue overflow'
   await queue.scroll_into_view_if_needed()
   await queue.screenshot(path=str(ROOT/'approval-phone.png'))
   print('PASS: controlled history failure/retry, edited recipient draft, uncertain delivery, no fallback or duplicate call, phone approval layout')
   await page.goto('http://localhost:8080/',wait_until='domcontentloaded')
   await expect(page.get_by_role('textbox',name='Task for MAX',exact=True)).to_have_count(0)
   assert await page.locator('.max-workspace').count()==0,'AURA scoped styles'
   assert not errors,errors
   await fixtures.close()
   print('PASS: AURA stays separate; no page errors')
  except Exception:
   print('FAILED at',page.url); print(await page.locator('body').aria_snapshot())
   if 'fp' in locals(): print('FIXTURE SNAPSHOT',await fp.locator('body').aria_snapshot())
   await page.screenshot(path=str(ROOT/'failure.png')); raise
  finally:await browser.close()
asyncio.run(main())
