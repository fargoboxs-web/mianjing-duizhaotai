// 本地预览：node dev-server.js  → http://localhost:3000
const http = require('http'), fs = require('fs'), path = require('path'), url = require('url');
const handler = require('./api/research');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
http.createServer((req, res) => {
  const u = url.parse(req.url, true);
  if (u.pathname === '/api/research') {
    req.query = u.query;
    res.status = c => { res.statusCode = c; return res; };
    res.send = b => res.end(b);
    return handler(req, res);
  }
  const f = path.join(__dirname, u.pathname === '/' ? 'index.html' : u.pathname);
  if (!f.startsWith(__dirname) || !fs.existsSync(f) || f.includes('/lib/') || f.includes('/api/')) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('Content-Type', types[path.extname(f)] || 'text/plain');
  fs.createReadStream(f).pipe(res);
}).listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
