import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {randomUUID,createHmac} from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from './app.js';
import {env} from './config/environment.js';
import {getPool,closePool,setCustomPool} from './config/database.js';
assert.equal(env.nodeEnv,'development');
assert.match(env.payment.keyId,/^rzp_test_/);
const id='E2E-'+randomUUID().slice(0,16);
const [resident,manager,room]=['U','A','R'].map(x=>id+'-'+x);
const db=await (await getPool()).getConnection();
const sql=(s,b=[])=>db.execute(s,b,{autoCommit:false});
const exec={execute:sql,commit:async()=>{},rollback:async()=>{},release:async()=>{}};
setCustomPool({...exec,getConnection:async()=>exec});
const originalFetch=globalThis.fetch;
const auth=x=>'Bearer '+jwt.sign({sub:x},env.jwt.accessSecret,{expiresIn:'5m'});
const order='order_'+id, payment='pay_'+id;
const check=(res,status)=>{assert.equal(res.status,status,JSON.stringify(res.body));return res.body.data};
try{
for(const [i,role] of [[resident,'user'],[manager,'admin']]){
 const contact=i+'@example.test'; const phone=i.slice(4);
 await sql("INSERT INTO users (id,role_id,full_name,email,normalized_email,mobile,normalized_mobile,password_hash,email_verified,mobile_verified,verification_status,account_status,gender) VALUES (:1,(SELECT id FROM roles WHERE name=:2),'E2E fixture',:3,:4,:5,:6,'disabled',1,1,'Verified','Active','Female')",[i,role,contact,contact,phone,phone]);
}
await sql("INSERT INTO rooms (id,room_number,room_name,location,address,monthly_rent,security_deposit,room_type,total_beds,available_beds) VALUES (:1,:2,'E2E fixture','Test','Test',100,1,'Single',1,1)",[room,room]);
const api=request(app), client=auth(resident);
const booking=check(await api.post('/api/bookings').set('Authorization',client).send({roomId:room,joiningDate:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(),stayDurationMonths:1,agreementAccepted:true}),201);
assert.equal(booking.status,'Pending');
check(await api.patch('/api/bookings/admin/'+booking.bookingId+'/review').set('Authorization',auth(manager)).send({decision:'Approved'}),200);
const getBooking=async()=> (await sql('SELECT status FROM bookings WHERE id=:1',[booking.bookingId])).rows[0].STATUS;
assert.equal(await getBooking(),'Payment Pending');
console.log('Booking submitted and approved for a ₹1 deposit.');
const sendOrder=()=>api.post('/api/payments/orders').set('Authorization',client).send({bookingId:booking.bookingId,amount:1,paymentPurpose:'BookingDeposit'});
const data=check(await sendOrder(),201);
assert.equal(data.amount,100);
let finish;
const done=new Promise(resolve=>finish=resolve);
const server=createServer(async(req,res)=>{
 if(req.method==='GET'){
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.end(`<!doctype html><title>Cozykin Stays ₹1 test checkout</title><h1>Cozykin Stays ₹1 test checkout</h1><p>Razorpay Test Mode. Choose Netbanking and then Success on the mock bank screen.</p><button id="pay">Pay ₹1 in Test Mode</button><pre id="result"></pre><script src="https://checkout.razorpay.com/v1/checkout.js"></script><script>document.querySelector('#pay').onclick=()=>new Razorpay({key:${JSON.stringify(data.keyId)},order_id:${JSON.stringify(data.orderId)},amount:100,currency:'INR',name:'Cozykin Stays Test',handler:async p=>{const r=await fetch('/',{method:'POST',body:JSON.stringify(p)});document.querySelector('#result').textContent=await r.text()}}).open()</script>`);
 return;
 }
 try{
 let raw='';for await(const chunk of req)raw+=chunk;
 const p=JSON.parse(raw);
 const result=check(await api.post('/api/payments/verify').set('Authorization',client).send({orderId:p.razorpay_order_id,paymentId:p.razorpay_payment_id,signature:p.razorpay_signature}),200);
 assert.equal(result.status,'Paid');
 assert.equal(await getBooking(),'Confirmed');
 assert.equal((await sql('SELECT available_beds FROM rooms WHERE id=:1',[room])).rows[0].AVAILABLE_BEDS,0);
 const summary='Real Razorpay test capture '+p.razorpay_payment_id+' verified. Payment Paid, booking Confirmed, one bed allocated.';
 console.log(summary);res.end(summary);finish(true);
 }catch(e){res.statusCode=409;res.end('Verification pending or failed. Check the test terminal.');console.error(String(e));}
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(8471,'127.0.0.1',resolve)});
console.log('Checkout ready at http://127.0.0.1:8471 for order '+data.orderId);
const timeout=setTimeout(()=>finish(false),900000);
try{if(!await done)console.log('Checkout timed out.')}finally{clearTimeout(timeout);server.close();}
}finally{
setCustomPool(null);await db.rollback();await db.close();await closePool();console.log('Oracle fixtures rolled back.');
}
