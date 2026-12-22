const { createHmac, timingSafeEqual, randomBytes } = require('node:crypto')
const { gunzipSync } = require('node:zlib')

const attempts = new Map()
const lifetime = 4 * 60 * 60
const cookie = '__Host-archive'
const equal = (a,b) => a.length === b.length && timingSafeEqual(a,b)

module.exports = (req,res) => {
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Type','application/json')
  const fail = status => res.status(status).end('{}')
  const { ARCHIVE_SECRET:key, ARCHIVE_PASSWORD:pass, ARCHIVE_DATA:data } = process.env
  if (!key || !pass || !data) return fail(503)
  const now = Math.floor(Date.now()/1000)
  const sign = str => createHmac('sha256',key).update(str).digest()
  function setCookie(value,age) {
    res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age)
  }
  if (req.method === 'POST') {
    if (req.headers['x-archive'] !== '1' || !/^application\/json\b/i.test(req.headers['content-type']||'')) return fail(403)
    if (req.body?.logout) {
      setCookie('',0)
      return res.status(204).end()
    }
    const ip = req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress
    for(const [id,bucket] of attempts) if(bucket.reset <= now) attempts.delete(id)
    const bucket = attempts.get(ip) || {reset:now+300, count:0}
    if (bucket.count >= 6) {
      res.setHeader('Retry-After',String(bucket.reset-now))
      return fail(429)
    }
    const input = req.body?.password
    if (typeof input !== 'string' || input.length>512 || !equal(sign('pass:'+input),sign('pass:'+pass))) {
      bucket.count++
      attempts.set(ip,bucket)
      return fail(401)
    }
    attempts.delete(ip)
    const sid = (now+lifetime)+'.'+randomBytes(16).toString('hex')
    setCookie(sid+'.'+sign('session:'+sid).toString('hex'),lifetime)
  } else if (req.method === 'GET') {
    const raw = (req.headers.cookie||'').split(/;\s*/).find(c=>c.startsWith(cookie+'='))?.slice(cookie.length+1)||''
    if (!/^\d{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(raw)) return fail(401)
    const [expiry,salt,mac] = raw.split('.')
    if (+expiry <= now || !equal(sign('session:'+expiry+'.'+salt),Buffer.from(mac,'hex'))) return fail(401)
  } else return fail(405)
  return res.status(200).end(gunzipSync(Buffer.from(data,'base64')))
}
