"""Run from repository root with Python and ReportLab installed."""
from pathlib import Path
import re, subprocess, sys
sys.path.insert(0,'node_modules/.pdf-tools')
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from reportlab.lib.colors import HexColor
from datetime import date
out=Path('output/pdf/Cozykin-Stays-Project-Guide.pdf')
out.parent.mkdir(parents=True,exist_ok=True)
c=Canvas(str(out),pagesize=(595,842))
c.setTitle('Cozykin Stays | Engineering handbook')
ink='#122E45'
sea='#00776F'
grey='#496175'
mist='#E8F5F2'
white='#FFFFFF'
n=0
toc=[]
def box(x,y,w,h,color):
 c.setFillColor(HexColor(color))
 c.rect(x,842-y-h,w,h,stroke=0,fill=1)
def txt(x,y,s,size=10,color=ink,b=False,font=None):
 f=font or ('Helvetica-Bold' if b else 'Helvetica')
 assert x+c.stringWidth(s,f,size)<594,(n,s)
 c.setFont(f,size)
 c.setFillColor(HexColor(color))
 c.drawString(x,842-y,s)
def page(title,section='GUIDE',new=True):
 global n,y,current
 if n:c.showPage()
 n+=1
 current=(title,section)
 if new:
  toc.append((title,n))
  c.bookmarkPage(str(n))
  c.addOutlineEntry(title,str(n))
 box(0,0,595,7,sea)
 txt(38,39,'COZYKIN   /   STAYS',10,sea,True)
 txt(375,39,section,9,grey,True)
 if n>1:txt(38,82,title,23,ink,True)
 box(38,795,519,1,mist)
 txt(38,816,'ENGINEERING HANDBOOK     /     '+date.today().isoformat(),8,grey)
 txt(525,816,'%03d'%n,9,sea,True)
 y=111
def need(h):
 if y+h>781:page(*current,False)
def para(s):
 global y
 lines=simpleSplit(s,'Helvetica',11,510)
 need(len(lines)*15+6)
 for line in lines:
  txt(39,y,line,11)
  y+=15
 y+=6
def head(s,h=60):
 global y
 need(h)
 box(38,y-12,519,23,mist)
 txt(46,y+3,s,11,sea,True)
 y+=28
def row(a,b,w=183):
 global y
 l=simpleSplit(a,'Helvetica-Bold',9,w-9)
 r=simpleSplit(b,'Helvetica',9,515-w)
 h=max(len(l),len(r))*12+9
 need(h)
 for j,t in enumerate(l):txt(39,y+j*12,t,9,ink,True)
 for j,t in enumerate(r):txt(39+w,y+j*12,t,9,grey)
 y+=h
 box(38,y-14,519,0.6,mist)
def diagram(rows):
 global y
 for i,labels in enumerate(rows):
  width=519/len(labels)
  for j,s in enumerate(labels):
   x=39+j*width
   box(x,y,width-4,26,sea if i%2 else ink)
   txt(x+(width-4-c.stringWidth(s,'Helvetica-Bold',10))/2,y+17,s,10,white,True)
  y+=26
  if i<len(rows)-1:
   for j in range(max(len(labels),len(rows[i+1]))):
    x=296 if len(labels)==len(rows[i+1])==1 else 296+(j-.5)*259
    c.setStrokeColor(HexColor(sea))
    c.line(x,842-y,x,827-y)
    c.line(x-4,831-y,x,827-y)
    c.line(x+4,831-y,x,827-y)
   y+=17
 y+=21
def read(p):return Path(p).read_text(encoding='utf-8-sig')
sql='\n'.join(read(p) for p in sorted(Path('Backend/migrations').glob('*.sql')) if not p.name.startswith('002'))
tables=re.findall(r'CREATE TABLE (\w+) \((.*?)\)\s*;',sql,re.S|re.I)
app=read('Backend/app.js')
routes=[]
for prefix,name in re.findall(r"app.use\('(/api[^']*)', (\w+Routes)\)",app):
 src=read('Backend/routes/'+name+'.js')
 items=re.findall(r"router\.(get|post|put|patch|delete)\(\s*'([^']+)'(.*?)\);",src,re.S)
 routes.append((prefix,name,items))
files=sorted(p for p in subprocess.check_output(['git','ls-files','--cached','--others','--exclude-standard'],text=True).splitlines() if Path(p).is_file() and (p.endswith(('.js','.jsx','.ts','.tsx','.md','.sql','.css','.json','.html','.cmd','.py','.example','.cjs','.mjs')) or p.endswith('gitignore')) and not any(k in p for k in ['.agents/','node_modules/','uploads/','dist/']))
page('Engineering handbook')
box(0,0,595,310,ink)
txt(40,55,'COZYKIN   /   STAYS                                      ENGINEERING     01',11,'#87E2CD',True)
txt(39,147,'Cozykin Stays',42,white,True)
txt(39,197,'Engineering handbook',30,white,True)
txt(40,256,'React web     /     Express API     /     Oracle     /     Expo mobile',13,white)
y=352
head('How to use this handbook')
para('Follow a resident through identity checks, booking, payment and occupancy. Then use the implementation reference to trace a screen to its endpoint, controller and database constraints. The PDF bookmarks open individual sections.')
for a,b in [('Operate','Local startup, account roles, configuration and verification'),('Understand','Architecture, resident journey, payments, matching and support'),('Maintain','Integration boundaries, failure recovery and release checks'),('Reference',f'{len(tables)} Oracle tables, {sum(len(r[2]) for r in routes)} mounted route entries including aliases, and {len(files)} project files')]:row(a,b,115)
y+=20
para('Scope covers the working tree and the local review environment. Credentials, personal records, generated builds, dependencies and user uploads are excluded. Provider tests use sandbox payments. Device and production limitations are listed separately.')
page('Local startup & operations')
head('01    Prepare the workspace')
para('Use Node.js with npm and an Oracle database. Run npm ci in the root, Frontend, Backend and Mobile directories using their lockfiles. On PowerShell use npm.cmd. Preserve existing .env files. For fresh installs copy the example in each package and supply private values locally.')
head('02    Connect the database')
para('Set ORACLE_PROFILE=local in Backend/.env for COZYKIN on 127.0.0.1:1521/XEPDB1. Run npm run db:ping and npm run db:check in Backend. On a new schema run npm run migrate first. Sample data is optional. Preview with npm run seed:check and apply with npm run seed:review.')
para('The runner uses 001 and 003 through 007. Script 002 contains optional PL/SQL outside the normal path. Avoid installing duplicate business logic. Back up existing schemas and inspect changes before applying a migration.')
head('03    Review or develop')
para('From Backend run npm run review:build after UI changes, then npm run review. Start-Review.cmd is the Windows shortcut. Restart after server or environment changes. Keep this credentialed environment on loopback.')
for a,b in [('localhost:5173','React site. Set VITE_DEMO_MODE=false for API-backed workflows.'),('localhost:5000','Express server. Routes in the reference include the /api prefix.'),('localhost:8081','Expo web preview. A native device needs a reachable development API. Use EXPO_PUBLIC_API_URL without /api.'),('Development','Run npm run dev separately in Backend and Frontend. Run npm start in Mobile. Stop the preview first to release shared ports.')]:row(a,b,130)
head('04    Select a role')
para('Use the local superadmin identity from Backend/.env for privileged work. Review fixtures include manager, resident, student and applicant at example.test. Use SEED_PASSWORD for fixture sign-in. Keep shared test passwords isolated from deployments.')
page('System architecture')
diagram([['React + Vite   /   browser','Expo   /   device or web'],['Express REST + Socket.IO   /   server.js and app.js'],['Authentication   /   permissions   /   validation   /   error mapping'],['Controllers and transaction logic','Services and provider adapters'],['Oracle pool + managed files','SMTP, Twilio and Razorpay']])
head('Request path')
para('The React live screens and Expo features call the API. Express applies middleware and mounts domain routers. Route handlers read the authenticated principal, enforce resource ownership and execute SQL using bound parameters. Transactional operations share a connection until commit or rollback.')
head('Session boundary')
para('Browser sessions use cookies. Expo sends a bearer token and omits cookies. Tokens in the mobile client live in memory, so a reload or expiration requires sign-in. Password changes revoke other sessions and disconnect their sockets. Access control belongs on the server even when UI actions are hidden.')
head('Event path')
para('Socket.IO authenticates sessions and joins user and role rooms. Notification events trigger client updates. REST remains the source of message history. WebRTC uses signaling and temporary TURN credentials. Binary media does not belong in Oracle chat rows.')
head('Data boundary')
para('Oracle stores business records and file references. Keep identity evidence separate from public room images. Preserve encryption keys with database backups and restrict access to evidence and audit logs.')
page('The web application','FRONTEND')
para('Cozykin Stays helps students find accommodation, choose roommates and manage a stay. A manager processes requests from several residents. A super administrator oversees privileged actions. React gives each person a different view of the same records.')
head('From a URL to a dashboard')
diagram([['main.jsx   /   React entry'],['App.jsx   /   URL and role checks'],['Resident dashboard','Manager and superadmin'],['Live feature components and API client']])
head('How the interface works')
for a,b in [
 ('Public pages','Visitors can browse accommodation, read about safety, contact staff and begin registration. A visitor can inspect a listing before signing in.'),
 ('Session and navigation','AuthContext shares the signed-in user. Protected routes check the role before displaying a dashboard. Express checks permission again on each protected operation.'),
 ('Live data','services/apiClient.js selects the API origin. Set VITE_DEMO_MODE=false for Oracle data. In live/shared.jsx, resource hooks load records and action forms submit changes. Reloading after a successful mutation shows the stored state.'),
 ('Resident workspace','Account.jsx handles profile and evidence. Rooms.jsx and Stays.jsx cover finding a room and managing occupancy. Connections.jsx covers roommate communication.'),
 ('Staff workspace','Dashboard.jsx assembles screens according to permissions. A manager can review a case or booking. The super administrator manages privileged features such as administrator access.')]:row(a,b,145)
head('Example to demonstrate')
para('Open the room list in two sessions. Edit a disposable listing as a manager, then refresh Explore as a resident. Confirm the new price survives a browser refresh. This checks the entire read and update path.')
page('How the server handles a request','BACKEND')
para('Node.js runs the Express API. Both clients send HTTP requests to port 5000. Only the server holds Oracle credentials and payment, messaging and mail secrets.')
head('Follow a room lookup')
for a,b in [
 ('1   Start','server.js tests Oracle before opening the HTTP listener. app.js installs request handling, security headers, rate limits and route groups.'),
 ('2   Route','GET /api/rooms reaches roomRoutes. The matching controller retrieves public listings. A selected room has its own detail and availability requests.'),
 ('3   Query','config/database.js borrows a connection from the pool. SQL bind variables keep parameters separate from statements. Row names are normalized for JavaScript.'),
 ('4   Respond','The API returns JSON. The client reads the data and renders cards. A successful response with zero rooms calls for an empty state. A failed request needs a retry or configuration check.')]:row(a,b,120)
head('How a write differs')
para('A create request sends form values in a POST body. PATCH changes selected fields. DELETE is available for supported removal actions. A booking cancellation is a business decision with a status history. Check the endpoint reference before choosing an HTTP method.')
para('For related writes the transaction helper uses one connection. A successful operation commits. An error rolls back the changes. This matters when a payment and an available bed must change together.')
head('Authentication and authorization')
para('Registration hashes passwords with bcrypt. Login compares the supplied password with the stored hash. A session identifies the caller. The API then checks role, permission and ownership. Knowing another booking ID does not grant access to it.')
head('Oracle profiles')
para('ORACLE_LOCAL_* and ORACLE_DOCKER_* hold separate credentials. Docker Free normally uses FREEPDB1. Publish a different host port such as 1522 if XE occupies 1521. Switching profiles does not copy records. In DBeaver use the Oracle driver and XEPDB1 as the local service name.')
page('The Android resident app','MOBILE')
para('React Native renders the student experience on Android. Expo provides the development runtime and build tooling. The mobile app calls the same Express endpoints as the website, so a decision made on the web becomes visible after a refresh.')
head('Screen map')
for a,b in [
 ('App.tsx','Controls tabs and session state. Guests can explore rooms, open Contact or sign in. Staff use the web dashboard.'),
 ('Auth and Verification','Register, verify contacts, recover a password and request identity review. A contact code proves control of a contact channel. A reviewer decides identity status.'),
 ('Dashboard and Account','Open profile, preferences, notifications, privacy and security controls. A reload can require a fresh login because the access token lives in memory.'),
 ('Community and Stay','Open matches and messages, inspect bookings and manage the current stay. Some actions appear only after check-in or completion.'),
 ('Payment platform','Deposit.web.tsx provides browser checkout. The native Deposit.tsx directs residents to Bookings on the web to pay.')]:row(a,b,145)
head('Run on a phone from the repository root')
row('npm --prefix Backend start','Start the Oracle-backed API. Keep the terminal open.',195)
row('npm run phone:usb','In a second terminal, connect one authorized Android device. The launcher starts Metro if needed, prepares the bundle and forwards ports 5000 and 8081.',195)
row('npm --prefix Mobile run phone','For Wi-Fi instead, scan the current QR in Expo Go. The phone must reach the laptop on both ports. A changed laptop address requires a new QR.',195)
head('Standalone release')
para('Set EXPO_PUBLIC_API_URL to a reachable HTTPS origin without /api in the EAS production environment. From Mobile run eas build -p android --profile production-apk for an installable APK. The production profile creates an Android App Bundle for store distribution.')
page('When an ID photo is outdated','CASE STUDY')
para('A 22-year-old applicant has a childhood photo on Aadhaar. A visual difference alone cannot establish identity. Cozykin offers a private review path so a person can assess current evidence. The app has no automated UIDAI or age-progressed face matching service.')
head('Two people, two screens')
diagram([['Student asks for assistance'],['Oracle stores a case and submission event'],['Authorized manager checks current evidence'],['Request information','Verify or reject']])
head('Walk through a fictional case')
for a,b in [
 ('Student','Sign in as applicant@example.test. Choose Private review, consent to contact and request assistance. Keep the case reference. Avoid uploading Aadhaar or using real documents in a demonstration.'),
 ('Manager','Sign in on the web as manager@example.test. Open Verification, refresh the queue and choose Review case. Arrange a private check using the supplied contact details. Scheduling takes place outside the app.'),
 ('Clarification','Select Information requested and explain the next step without ID numbers. The case stays under review while waiting for the student. The student refreshes status and resubmits.'),
 ('Decision','Review current evidence before ticking the confirmation and saving Verified. Rejection requires an explanation. Refresh the student screen to see the outcome. Approval persists after restarting the app.')]:row(a,b,115)
head('What protects the decision?')
para('The server checks the verifications permission, prevents self-review and compares the case revision. A stale review must be refreshed. The API records review events and updates the user status. The review notes are visible to the student.')
page('Resident journey')
diagram([['Register, verify contact details and sign in'],['Complete profile, preferences and required identity review'],['Choose available room, joining date and duration. Accept agreement.'],['Staff review   /   pending application'],['Approved with no deposit','Approved with deposit due'],['Allocate bed at approval','Verify capture and allocate bed'],['Confirmed   /   check in on or after joining day'],['Current stay   /   leave or replacement if needed   /   checkout']])
head('Where the flow can stop')
para('Staff can reject an application. A resident can request cancellation in Pending, Payment Pending or Confirmed state, subject to controller checks. Refresh after a conflict. An occupied room or a competing booking can change availability between browsing and approval.')
head('Dates and capacity')
para('Use a valid calendar date in YYYY-MM-DD format. Joining cannot be in the past in India. The API exposes check_in_open for confirmed bookings. Availability must be an integer between zero and total beds, with at least one total bed. Check room_memberships and stay records before correcting occupancy.')
head('Operations')
para('Staff review leave requests and replacement candidates. A replacement requires the applicable approvals and confirmations before staff finalize it. Check the outgoing stay, incoming membership and room count together. Review checkout records before handling refunds.')
page('Deposit lifecycle')
diagram([['Browser requests POST /api/payments/orders'],['Lock owned booking   /   compare pending status and INR deposit'],['Reuse pending gateway order or create one in paise'],['Checkout receipt via /verify','Signed event via /webhook'],['Reconcile provider evidence with payment and booking'],['Confirmed and allocated','Review conflict and refund status']])
head('Request contract')
para('Send bookingId, paymentPurpose equal to BookingDeposit and amount in rupees. The server derives the deposit key from the booking. The response supplies keyId, orderId, amount in paise and currency. A replacement reference is invalid. Rent, settlement and replacement charges need authoritative dues before orders can be enabled.')
head('Normal and interrupted checkout')
para('React and Expo web load Razorpay checkout with a 15-second script timeout. Compare the returned order ID, then submit orderId, paymentId and signature. A matching signature alone cannot establish capture. The backend checks provider evidence. A repeated settled receipt must leave exactly one bed allocated.')
para('If the modal closes or the network fails after payment, inspect payment history and the provider order before retrying. Investigate a captured payment with no allocation through payment events and refund review. A refund request, approval, dispatch and provider completion are distinct milestones.')
head('Sandbox boundary')
para('Use test keys. Keep the webhook secret separate from the API secret. Preserve raw request bytes for signature verification. Public HTTPS delivery and sandbox refund dispatch remain unverified. Never expose the full local preview for webhook testing.')
page('Module guide')
for title,body in [
('Account, recovery and verification','Auth handles registration, contact codes, sign-in and recovery. User routes manage profile and account data. Verification records document submissions and review events. Treat operator review separately from automated identity proof. Test denied access as well as successful retrieval.'),
('Room discovery and stays','Room images and amenities support discovery. Booking handlers coordinate approvals and availability. Stay handlers record check-in and checkout. Compare booking state with actual membership when investigating a missing current stay.'),
('Roommate discovery','Preferences feed compatibility and eligibility. Send a request from an eligible profile, inspect incoming and outgoing requests, then complete the required acceptance steps. An active match enables conversation. Use a second account to verify both views.'),
('Chat, notifications and calls','Load conversations, open the match and POST a message. The recipient receives a Chat notification. Expo reloads on connection, notification and blocking events. An open thread also polls every ten seconds while active. Web uses WebRTC signaling. Confirm block handling and relay connectivity on two networks.'),
('Leaving and replacement','Leave requests capture a date and reason. Reviewers can request more information. Replacement records link requests to candidates, approvals and confirmations. Recheck eligibility before finalization.'),
('Help and governance','Contact messages reach the staff inbox. Reviews, complaints, blocks, appeals and emergencies are separate records. Check the route reference for exposed operations. Audit logs and admin actions provide context for staff decisions.'),
('Roles and supervision','Use resident accounts to test ownership. Test each staff permission independently. Superadmin handles privileged operations including refund review and dispatch. A dashboard link alone never grants authority.')]:
 head(title,95)
 para(body)
page('Integration runbook')
for title,body in [
('Gmail SMTP','Keep EMAIL_USER, EMAIL_PASSWORD and EMAIL_FROM on the server. Use the Gmail app password. Authentication was checked. Test inbox delivery, recovery expiry and reuse with an approved recipient before launch.'),
('Twilio Verify','Use the SMS Verify service and restricted key for starting and checking codes. Bind the provider approval to the issued verification and intended number. A previous local test checked approval and replay rejection. Avoid repeated sends during diagnostics.'),
('Twilio TURN','Store separate server credentials. An eligible matched account receives temporary ICE configuration. Check expiry and relay candidates before diagnosing media. A successful relay candidate does not prove audio and video work end to end.'),
('Razorpay Test Mode','A previous sandbox run verified capture and replay with a temporary booking. Check the registered HTTPS webhook path and event history separately. Keep refund dispatch disabled until an approved test is ready.'),
('Identity and storage','Review the identity plan before enabling a production verifier. Define consent, retention, deletion, reviewer permissions and encrypted backup recovery. Do not place IDs or keys in public assets.'),
('Configuration inventory','The following names are read by backend configuration. Use Backend/.env.example for formats. Values must remain local. Client environment variables are visible in compiled bundles.')]:
 head(title,84)
 para(body)
keys=sorted(set(re.findall(r'process\.env\.([A-Z0-9_]+)',read('Backend/config/environment.js'))))
para('   /   '.join(keys))
page('Verification & release checks')
head('Repeatable checks from the project root')
for a,b in [('node --test Frontend/tests/*.test.js','Run browser project unit tests.'),('npm --prefix Backend test','Run API and service tests with controlled dependencies.'),('npm --prefix Backend run test:oracle','Exercise local Oracle workflows. Use a disposable test environment.'),('npm --prefix Backend run test:concurrency','Check competing operations and resulting allocations.'),('npm --prefix Backend run review:build','Build React, type-check Expo and export its web bundle.'),('python docs/handbook.py','Regenerate this document with Python and ReportLab. Review narrative after changes to business rules.')]:row(a,b,209)
head('Manual acceptance sequence')
para('1. Sign in as a resident and request an available room. Verify duplicate and past-date rejection. Review as staff. Check both zero-deposit and paid paths. Cancel one pending request and compare both clients.')
para('2. Simulate an unavailable checkout script. Verify the action becomes usable again. Restore networking, retry, close the modal, then complete a sandbox payment. Refresh both clients and confirm bed count and payment history.')
para('3. Open a matched pair on separate clients. Send a message, reconnect, block the partner and confirm access ends. Change a password and verify other sessions are revoked. Check keyboard focus, small screens and screen reader announcements.')
head('Outstanding work')
para('Native checkout, persistent mobile session rotation, push delivery and native calls remain open. Verify live chat on physical devices. Check accessibility and end-to-end browser flows. Validate provider webhook delivery, refunds and email recovery. Establish production identity verification and document lifecycle controls.')
head('Triage')
para('For a 401 check the session. For a 403 check role, ownership and eligibility. For a 409 refresh state before retrying. For connectivity failures check Oracle, API URL, CORS and the device network. Redact tokens, document links and personal details in diagnostic logs.')
page('Oracle relationships','DATA MODEL')
para('Read each branch downwards as a business relationship. The following dictionary contains the SQL definitions, including explicit foreign keys and checks. Some links depend on application logic.')
diagram([['roles   /   users'],['sessions, OTPs and verifications','preferences and match requests'],['documents and verification events','matches and roommate chats']])
diagram([['users   +   rooms'],['bookings'],['membership, check-in and checkout','payments and payment events'],['leave and replacement requests','refunds and dispatch records']])
head('Reading the schema')
para('VARCHAR2 holds bounded strings. NUMBER stores numeric fields and flags. DATE and TIMESTAMP represent calendar or event values. CLOB stores long text. PRIMARY KEY identifies a row. UNIQUE prevents duplicate values. REFERENCES identifies a parent. CHECK limits allowed values.')
head('Migration 007   /   room capacity')
para(' '.join(read(next(Path('Backend/migrations').glob('007*.sql'))).split()))
head('Operational notes')
para('The dictionary follows migration files. Compare with the deployed schema before repair. Preserve identifiers when following event history. Check database constraints and controller rules together.')
page('Table dictionary','DATA MODEL')
for name,body in tables:
 lines=re.sub(r'--[^\n]*','',body).strip().splitlines()
 head(name,min(600,34+len(lines)*13))
 for line in lines:
  line=' '.join(line.split())
  if not line:continue
  while line:
   k=105 if len(line)>105 else len(line)
   if k<len(line):k=line.rfind(' ',0,k) or k
   if k<1:k=105
   need(12)
   txt(40,y,line[:k],8,ink,font='Courier')
   y+=12
   line=line[k:].strip()
 y+=12
page('Indexes','DATA MODEL')
for idx in re.findall(r'CREATE (?:UNIQUE )?INDEX [^;]+;',sql,re.I):
 para(' '.join(idx.split()))
page('HTTP endpoints','API REFERENCE')
para('Combine the mount prefix in each band with the relative path below it. A leading colon denotes a parameter. The right column lists handlers. Check router-wide middleware, role checks and controller ownership before using an endpoint.')
for prefix,name,items in routes:
 head(prefix+'    /    '+name)
 for verb,path,body in items:
  h=re.findall(r'asyncHandler\((\w+)\)',body)
  guard=re.findall(r"require(?:Roles|Permission)\('([^']+)'",body)
  row(verb.upper()+' '+path,', '.join(h+guard) or 'See '+name+'.js',262)
 y+=10
page('Repository map','SOURCE REFERENCE')
for a,b in [('Frontend/src/live','API-backed React dashboards. Start at Dashboard and follow the selected tab to a feature. shared contains reusable actions and resource loading.'),('Frontend/src/pages','Page-level views. Check App and context before treating sample dashboard data as live.'),('Backend/routes','Map HTTP methods to validation, permissions and handlers. Prefixes are mounted in app.js.'),('Backend/controllers','Enforce business rules and orchestrate SQL. Use services for provider-specific work.'),('Backend/config','Load settings and establish Oracle pool and transaction helpers.'),('Backend/migrations','Apply schema scripts in runner order. Review the optional PL/SQL separately.'),('Mobile/src/features','Expo views by resident task. Metro resolves Deposit.web.tsx in the browser and Deposit.tsx on native.'),('Mobile/src/components','Shared rendering, form actions, resource loading and session expiry handling.'),('Project documents','Plans describe design intent. Cross-check implementation and tests before relying on a planned feature.')]:row(a,b)
head('Tracing a payment defect')
para('Start at Frontend/src/live/Stays.jsx or Mobile/src/features/Deposit.web.tsx. Follow paymentRoutes to paymentController. Check paymentService for gateway errors and settlementService for state transitions. Inspect payments, payment_events and the associated booking before considering a refund.')
page('File inventory','SOURCE REFERENCE')
last=None
for p in sorted(files,key=lambda p:(str(Path(p).parent),p)):
 f=Path(p)
 folder=f.parent.as_posix()
 if last!=folder:
  head(folder if folder!='.' else 'Project root')
  last=folder
 label=re.sub('([a-z])([A-Z])',r'\1 \2',f.stem).replace('_',' ')
 desc={'package.json':'Package scripts and dependency requirements','package-lock.json':'Pinned dependency tree for npm ci','.env.example':'Configuration template for local setup','.gitignore':'Protect local and generated files from version control','Start-Review.cmd':'Start the local review environment','handbook.py':'Generate this PDF from project metadata','app.js':'Configure Express middleware and API mounts','server.js':'Start HTTP, database and real-time services','App.tsx':'Expo session state and screen navigation','main.jsx':'Mount the React application','App.jsx':'Compose the web application and navigation','Deposit.tsx':'Explain the browser checkout option on native','Deposit.web.tsx':'Create a deposit order and submit checkout evidence'}.get(f.name)
 if not desc:
  if f.suffix in ('.js','.tsx','.ts','.jsx'):
   exports=re.findall(r'export (?:default )?(?:async )?(?:function|class|const) (\w+)',read(f))
   desc={'routes':'Register HTTP endpoints for ','controllers':'Handle requests in ','middleware':'Apply request checks in ','services':'Provide shared operations in ','scripts':'Run maintenance or diagnostics with ','features':'Render Expo screens for ','tests':'Regression checks for ','live':'Render live views and actions for ','pages':'Display web page for ','components':'Reusable UI for ','context':'Share application state for ','api':'Connect to backend through '}.get(f.parent.name,'Application logic for ')+label
   if exports:desc+=' / '+', '.join(exports[:4])
  else:desc={'.css':'Style ','.md':'Read guidance for ','.sql':'Database changes for ','.json':'Configuration for ','.html':'HTML entry for '}.get(f.suffix,'Project settings for ')+label
 row(f.name,desc,229)
 y+=1
page('Section locator','NAVIGATION')
for title,num in toc[:]:
 row(title,'Page '+str(num),340)
c.save()
print(n,len(files),len(tables),[(name,len(items)) for _,name,items in routes])

